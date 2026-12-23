// Public indexes supply candidates. Re-read balances and supply at one confirmed slot.
const entries = new Map(),
  cooldowns = new Map();
export function cached(key, ttl, load) {
  const old = entries.get(key);
  if (old && old.until > Date.now()) return old.task;
  const record = { until: Infinity };
  record.task = Promise.resolve()
    .then(load)
    .then(
      (value) => {
        record.until = Date.now() + ttl;
        return value;
      },
      (error) => {
        if (entries.get(key) === record) entries.delete(key);
        throw error;
      },
    );
  if (entries.size >= 64) entries.delete(entries.keys().next().value);
  entries.set(key, record);
  return record.task;
}
export async function read(url, body, timeout = 8000) {
  const host = new URL(url).origin;
  if (cooldowns.get(host) > Date.now()) throw Error("Provider cooling down");
  const r = await fetch(url, {
    redirect: "error",
    credentials: "omit",
    cache: "no-store",
    signal: AbortSignal.timeout(timeout),
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  if ([429, 403].includes(r.status)) {
    const h = r.headers.get("retry-after");
    const ms = Number(h) * 1000 || Date.parse(h) - Date.now() || 0;
    cooldowns.set(host, Date.now() + Math.max(30000, ms));
  }
  if (!r.ok) throw Error("Provider unavailable");
  const json = await r.json();
  if ([-32029, 429].includes(json?.error?.code))
    cooldowns.set(host, Date.now() + 30000);
  return json;
}
const hosts = [
  "https://solana-rpc.publicnode.com",
  "https://api.mainnet-beta.solana.com",
];
export function rpc(method, params, ttl = 10000) {
  return cached(JSON.stringify([method, params]), ttl, async () => {
    for (const host of hosts) {
      try {
        const { result } = await read(
          host,
          { jsonrpc: "2.0", id: 1, method, params },
          5000,
        );
        if (result != null)
          return {
            result,
            source: new URL(host).hostname,
            observedAt: new Date().toISOString(),
          };
      } catch {}
    }
    throw Error("RPC unavailable or rate limited. Retry later.");
  });
}
export function groupAccounts(mint, rows, supply, program, valid) {
  if (supply <= 0n) return null;
  const owners = new Map(),
    delegates = new Map();
  let total = 0n,
    count = 0;
  for (const row of rows) {
    const p = row?.data?.parsed,
      i = p?.info;
    if (
      row?.owner !== program ||
      p?.type !== "account" ||
      i?.mint !== mint ||
      !valid(i.owner) ||
      !["initialized", "frozen"].includes(i.state) ||
      !/^\d{1,20}$/.test(i.tokenAmount?.amount) ||
      typeof i.tokenAmount.amount !== "string"
    )
      continue;
    const n = BigInt(i.tokenAmount.amount);
    if (!n) continue;
    const group = owners.get(i.owner) || {
      owner: i.owner,
      accounts: 0,
      amount: 0n,
    };
    group.accounts++;
    group.amount += n;
    owners.set(i.owner, group);
    if (
      valid(i.delegate) &&
      /^\d+$/.test(i.delegatedAmount?.amount) &&
      BigInt(i.delegatedAmount.amount) > 0n
    ) {
      if (!delegates.has(i.delegate)) delegates.set(i.delegate, new Set());
      delegates.get(i.delegate).add(i.owner);
    }
    total += n;
    count++;
  }
  if (!count || total > supply) return null;
  const bps = (n) => Number((n * 10000n) / supply);
  return {
    accounts: count,
    shareBps: bps(total),
    owners: [...owners.values()]
      .map(({ owner, accounts, amount }) => ({
        owner,
        accounts,
        shareBps: bps(amount),
      }))
      .sort((a, b) => b.shareBps - a.shareBps),
    commonDelegates: [...delegates]
      .filter(([, set]) => set.size > 1)
      .map(([delegate, set]) => ({ delegate, owners: [...set] })),
  };
}
export function initializedBy(tx, creator, programs, valid) {
  const msg = tx?.transaction?.message;
  if (
    tx?.meta?.err !== null ||
    !msg?.accountKeys?.some((k) => k.pubkey === creator && k.signer === true)
  )
    return [];
  return [
    ...(msg.instructions || []),
    ...(tx.meta.innerInstructions || []).flatMap((x) => x.instructions || []),
  ]
    .filter(
      (i) =>
        programs.includes(i.programId) &&
        ["initializeMint", "initializeMint2"].includes(i.parsed?.type) &&
        valid(i.parsed?.info?.mint),
    )
    .map((i) => i.parsed.info.mint);
}
async function history(creator, mint, programs, valid) {
  if (!creator) return null;
  return cached("history:" + creator + ":" + mint, 180000, async () => {
    const { result } = await rpc(
      "getSignaturesForAddress",
      [creator, { limit: 3, commitment: "confirmed" }],
      180000,
    );
    const signatures = result
      .slice(0, 3)
      .filter(
        (x) =>
          x.err === null && /^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(x.signature),
      )
      .map((x) => x.signature);
    const found = new Map();
    const deadline = Date.now() + 5500;
    let inspected = 0;
    for (const signature of signatures) {
      if (Date.now() >= deadline) break;
      try {
        const tx = await rpc(
          "getTransaction",
          [
            signature,
            {
              encoding: "jsonParsed",
              commitment: "confirmed",
              maxSupportedTransactionVersion: 0,
            },
          ],
          300000,
        );
        for (const addr of initializedBy(tx.result, creator, programs, valid))
          if (addr !== mint) found.set(addr, signature);
        inspected++;
      } catch {
        break;
      }
    }
    return inspected
      ? {
          inspected,
          otherMints: [...found].map(([address, signature]) => ({
            address,
            signature,
          })),
        }
      : null;
  });
}
const lpReads = new Map();
export function lpChange(key, slot, supply) {
  const prev = lpReads.get(key);
  if (prev && prev.slot >= slot) return prev.slot === slot ? prev.change : null;
  const change =
    prev && prev.supply > 0n
      ? {
          fromSlot: prev.slot,
          deltaAtomic: String(BigInt(supply) - prev.supply),
          deltaBps: Number(
            ((BigInt(supply) - prev.supply) * 10000n) / prev.supply,
          ),
        }
      : null;
  if (lpReads.size >= 64) lpReads.delete(lpReads.keys().next().value);
  lpReads.set(key, { slot, supply: BigInt(supply), change });
  return change;
}
export async function evidence(mint, accounts, valid, programs) {
  const result = {
    holders: null,
    pool: null,
    creator: null,
    history: null,
    indexedOtherMints: null,
  };
  const [index, pool] = await Promise.all([
    cached("index:" + mint, 120000, async () => {
      const b = await read(
        "https://api.rugcheck.xyz/v1/tokens/" + mint + "/report",
      );
      if (b.mint !== mint) return null;
      return {
        keys: [
          ...new Set((b.topHolders || []).map((x) => x.address).filter(valid)),
        ].slice(0, 8),
        creator: valid(b.creator) ? b.creator : null,
        other: [
          ...new Set(
            (b.creatorTokens || [])
              .map((t) => t?.mint || t?.address || t)
              .filter((x) => valid(x) && x !== mint),
          ),
        ].slice(0, 10),
      };
    }).catch(() => null),
    cached("pool:" + mint, 60000, async () => {
      const b = await read(
        "https://api-v3.raydium.io/pools/info/mint?mint1=" +
          mint +
          "&poolType=standard&poolSortField=liquidity&sortType=desc&pageSize=1&page=1",
      );
      const p = b?.data?.data?.[0];
      if (
        !b.success ||
        p?.type !== "Standard" ||
        ![p.mintA?.address, p.mintB?.address].includes(mint) ||
        !valid(p.lpMint?.address) ||
        !valid(p.id)
      )
        return null;
      return {
        id: p.id,
        lp: p.lpMint.address,
        burnPercent:
          Number.isFinite(p.burnPercent) &&
          p.burnPercent >= 0 &&
          p.burnPercent <= 100
            ? p.burnPercent
            : null,
      };
    }).catch(() => null),
  ]);
  result.creator = index?.creator || null;
  if (result.creator && index.other.length)
    result.indexedOtherMints = index.other;
  const recent = history(result.creator, mint, programs, valid).catch(
    () => null,
  );
  const keys = index?.keys || [];
  if (keys.length || pool) {
    try {
      const { context, value, source, observedAt } = await accounts([
        mint,
        ...keys,
        ...(pool ? [pool.lp] : []),
      ]);
      const p = value[0]?.data?.parsed,
        program = value[0]?.owner;
      if (
        programs.includes(program) &&
        p?.type === "mint" &&
        typeof p.info?.supply === "string" &&
        /^\d{1,20}$/.test(p.info.supply)
      ) {
        result.slot = context.slot;
        result.source = source;
        result.observedAt = observedAt;
        result.holders = groupAccounts(
          mint,
          value.slice(1, 1 + keys.length),
          BigInt(p.info.supply),
          program,
          valid,
        );
        const lp = value.at(-1),
          meta = lp?.data?.parsed;
        if (
          pool &&
          programs.includes(lp?.owner) &&
          meta?.type === "mint" &&
          meta.info?.isInitialized &&
          typeof meta.info.supply === "string" &&
          /^\d{1,20}$/.test(meta.info.supply)
        ) {
          result.pool = {
            ...pool,
            lpRawSupply: meta.info.supply,
            change: lpChange(pool.lp, context.slot, meta.info.supply),
            lpDecimals: meta.info.decimals,
          };
        }
      }
    } catch {}
  }
  result.history = await recent;
  result.creatorInSample =
    result.creator && result.holders
      ? result.holders.owners.some((x) => x.owner === result.creator)
      : null;
  return result;
}
