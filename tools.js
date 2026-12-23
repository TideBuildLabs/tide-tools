const endpoint = "https://api.mainnet-beta.solana.com";
const usdc = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const sol = "So11111111111111111111111111111111111111112";
const vaults = [
  "DQyrAcCrDXQ7NeoqGgDCZwBvWDcYmFCjSb9JtteuvPpz",
  "HLmqeL62xR1QoZ1HKKbXRrdN1p3phKpxRMb2VVopvBBz",
];
const legacy = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const token22 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const check = (condition, msg = "Invalid input") => {
  if (!condition) throw Error(msg);
};
const amount = {
  type: "string",
  pattern: "^[0-9]{1,18}([.][0-9]{1,9})?$",
  description: "Positive decimal, up to nine fractional digits",
};
const schema = (properties) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
export function catalog(online = false) {
  return [
    [
      "exit_ladder",
      "Compare independent 10%, 25%, 50% and 100% hypothetical sales. Reserves use whole token units. Model assumes a constant product pool and 25 bps pool fee.",
      { base: amount, quote: amount, size: amount },
    ],
    [
      "price_impact",
      "Compare execution price with reference price in the same units. Positive bps means less received per unit.",
      { reference: amount, received: amount, size: amount },
    ],
    ...(online
      ? [
          [
            "sol_depth",
            "Read the two SOL/USDC vault balances at a confirmed Solana slot and model a sale sized in SOL.",
            { size: amount },
          ],
          [
            "mint_flags",
            "Check mint authority and freeze authority on a public Solana mint. Does not establish safety.",
            {
              mint: {
                type: "string",
                pattern: "^[1-9A-HJ-NP-Za-km-z]{32,44}$",
              },
            },
          ],
        ]
      : []),
  ].map(([name, description, properties]) => ({
    name,
    description,
    inputSchema: schema(properties),
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: name === "sol_depth" || name === "mint_flags",
    },
  }));
}
const scale = 1000000000n;
function units(x) {
  check(typeof x === "string" && new RegExp(amount.pattern).test(x));
  const [a, b = ""] = x.split(".");
  const n = BigInt(a) * scale + BigInt(b.padEnd(9, "0"));
  check(n > 0n);
  return n;
}
function dec(n) {
  return String(n / scale) + "." + String(n % scale).padStart(9, "0");
}
function ladder(x, y, n) {
  return {
    model:
      "constant product, 25 bps pool fee, no routing, transfer fees or gas",
    rows: [10, 25, 50, 100].map((pct) => {
      const sold = (n * BigInt(pct)) / 100n;
      const paid = (sold * 9975n) / 10000n;
      const out = (paid * y) / (x + paid);
      if (!out) return { pct, unknown: true };
      return {
        pct,
        sold: dec(sold),
        received: dec(out),
        lossBps: Number(((sold * y - out * x) * 10000n) / (sold * y)),
      };
    }),
  };
}
const cache = new Map();
let blocked = 0;
async function accounts(keys) {
  const key = keys.join(",");
  const old = cache.get(key);
  if (old?.expires > Date.now()) return old.value;
  check(Date.now() >= blocked, "RPC cooling down");
  const value = (async () => {
    const response = await fetch(endpoint, {
      method: "POST",
      redirect: "error",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(9000),
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getMultipleAccounts",
        params: [keys, { encoding: "jsonParsed", commitment: "confirmed" }],
      }),
    });
    if (response.status === 429)
      blocked =
        Date.now() +
        Math.max(30, Number(response.headers.get("retry-after")) || 0) * 1000;
    check(response.ok, "RPC unavailable");
    const { result } = await response.json();
    check(
      Number.isSafeInteger(result?.context?.slot) &&
        result.value?.length === keys.length,
      "Missing RPC data",
    );
    return result;
  })();
  if (cache.size >= 64) cache.delete(cache.keys().next().value);
  cache.set(key, { value, expires: Date.now() + 10000 });
  try {
    return await value;
  } catch {
    cache.delete(key);
    throw Error("RPC unavailable or rate limited");
  }
}
export async function run(name, args, online = false) {
  const t = catalog(online).find((x) => x.name === name);
  check(
    t &&
      args &&
      typeof args === "object" &&
      !Array.isArray(args) &&
      Object.keys(args).length === t.inputSchema.required.length,
  );
  for (const [k, v] of Object.entries(t.inputSchema.properties))
    check(
      Object.hasOwn(args, k) &&
        typeof args[k] === "string" &&
        new RegExp(v.pattern).test(args[k]),
    );
  if (name === "exit_ladder")
    return ladder(units(args.base), units(args.quote), units(args.size));
  if (name === "price_impact") {
    const ref = units(args.reference) * units(args.size);
    return {
      shortfallBps: String(
        ((ref - units(args.received) * scale) * 10000n) / ref,
      ),
    };
  }
  if (name === "mint_flags") {
    const {
      context,
      value: [a],
    } = await accounts([args.mint]);
    const p = a?.data?.parsed;
    check(
      [legacy, token22].includes(a?.owner) &&
        p?.type === "mint" &&
        p.info?.isInitialized &&
        ["mintAuthority", "freezeAuthority"].every((k) =>
          Object.hasOwn(p.info, k),
        ),
      "Unsupported mint",
    );
    return {
      slot: context.slot,
      mintAuthority: p.info.mintAuthority !== null,
      freezeAuthority: p.info.freezeAuthority !== null,
      token2022: a.owner === token22,
      warning: "Authority flags alone cannot verify resale or safety.",
    };
  }
  const size = units(args.size);
  const { context, value } = await accounts(vaults);
  const [x, y] = value.map((a, i) => {
    const p = a?.data?.parsed;
    check(
      a?.owner === legacy &&
        p?.type === "account" &&
        p.info.state === "initialized" &&
        p.info.mint === [sol, usdc][i] &&
        p.info.tokenAmount.decimals === [9, 6][i],
      "Unexpected vault",
    );
    const n = BigInt(p.info.tokenAmount.amount);
    check(n > 0n);
    return n * (i ? 1000n : 1n);
  });
  return {
    slot: context.slot,
    sol: dec(x),
    usdc: dec(y),
    warning: "Gross vault balances, not executable liquidity.",
    ...ladder(x, y, size),
  };
}
