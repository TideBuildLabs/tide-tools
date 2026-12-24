import { check, amount } from "./model.js";
import { cached, rpc, evidence } from "./evidence.js";
const usdc = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const sol = "So11111111111111111111111111111111111111112";
const legacy = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const token22 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
async function accounts(keys) {
  check(keys.length > 0 && keys.length <= 10);
  const { result, source, observedAt } = await rpc("getMultipleAccounts", [
    keys,
    { encoding: "jsonParsed", commitment: "confirmed" },
  ]);
  check(
    Number.isSafeInteger(result?.context?.slot) &&
      Array.isArray(result.value) &&
      result.value.length === keys.length,
    "Missing RPC data",
  );
  return { ...result, source, observedAt };
}
export { accounts, legacy, token22, usdc, sol };
const max = (1n << 64n) - 1n;
function isAddress(s) {
  if (typeof s !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s))
    return false;
  let n = 0n;
  for (const ch of s)
    n =
      n * 58n +
      BigInt(
        "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz".indexOf(
          ch,
        ),
      );
  return (
    s.match(/^1*/)[0].length + (n ? Math.ceil(n.toString(2).length / 8) : 0) ===
    32
  );
}
function atomic(x) {
  check(
    typeof x === "string" && /^\d{1,20}$/.test(x) && BigInt(x) <= max,
    "Invalid atomic amount",
  );
  return BigInt(x);
}
function display(n, d) {
  const s = String(n).padStart(d + 1, "0");
  return d ? (s.slice(0, -d) + "." + s.slice(-d)).replace(/\.?0+$/, "") : s;
}
const routes = [
  ["Raydium", "https://transaction-v1.raydium.io/compute/swap-base-in"],
  ["Jupiter", "https://api.jup.ag/swap/v1/quote"],
];
const cooldown = new Map();
async function estimate(mint, raw) {
  const [outputMint, symbol, d] =
    mint === usdc ? [sol, "wSOL", 9] : [usdc, "USDC", 6];
  for (const [provider, url] of routes) {
    if (cooldown.get(provider) > Date.now()) continue;
    try {
      const ray = provider === "Raydium";
      const query = new URLSearchParams({
        inputMint: mint,
        outputMint,
        amount: String(raw),
        slippageBps: "50",
        ...(ray ? { txVersion: "V0" } : {}),
      });
      const res = await fetch(url + "?" + query, {
        redirect: "error",
        credentials: "omit",
        cache: "no-store",
        signal: AbortSignal.timeout(6500),
      });
      if (res.status === 429)
        cooldown.set(
          provider,
          Date.now() +
            Math.max(30, Number(res.headers.get("retry-after")) || 0) * 1000,
        );
      check(res.ok);
      const body = await res.json();
      const q = ray ? body.data : body;
      check(
        (ray ? body.success === true : q.swapMode === "ExactIn") &&
          q.inputMint === mint &&
          q.outputMint === outputMint &&
          (ray ? q.inputAmount : q.inAmount) === String(raw) &&
          Array.isArray(q.routePlan) &&
          q.routePlan.length > 0,
      );
      const out = atomic(ray ? q.outputAmount : q.outAmount);
      const threshold = atomic(q.otherAmountThreshold);
      check(out > 0n && threshold <= out && threshold > 0n);
      return {
        status: "quoted",
        provider,
        symbol,
        estimated: display(out, d),
        threshold: display(threshold, d),
        slippageBps: 50,
        observedAt: new Date().toISOString(),
      };
    } catch {
      /* A failed provider cannot establish that the mint is unsellable. */
    }
  }
  return {
    status: "unavailable",
    reason:
      "No verified route response. Liquidity, service limits or network errors may be responsible.",
  };
}
export async function report(mint, size = "1") {
  check(isAddress(mint), "Enter a valid Solana mint address.");
  check(
    typeof size === "string" &&
      new RegExp(amount.pattern).test(size) &&
      /[1-9]/.test(size),
    "Enter a positive quantity with up to nine decimals.",
  );
  const {
    context,
    value: [account],
    source,
    observedAt,
  } = await accounts([mint]);
  const parsed = account?.data?.parsed,
    info = parsed?.info;
  check(
    [legacy, token22].includes(account?.owner) &&
      parsed?.type === "mint" &&
      info?.isInitialized === true,
    "No initialized SPL mint found. Check the address.",
  );
  const d = info.decimals,
    is22 = account.owner === token22;
  check(
    Number.isInteger(d) &&
      d >= 0 &&
      d <= 255 &&
      ["mintAuthority", "freezeAuthority"].every(
        (k) => info[k] === null || isAddress(info[k]),
      ),
    "Incomplete mint data",
  );
  const supply = atomic(info.supply);
  const [whole, frac = ""] = size.split(".");
  check(!/[1-9]/.test(frac.slice(d)), "Quantity exceeds mint precision.");
  const raw = BigInt(whole + frac.slice(0, d).padEnd(d, "0"));
  const extensions = is22
    ? Array.isArray(info.extensions)
      ? info.extensions.map((x) =>
          typeof x?.extension === "string" &&
          /^[a-zA-Z0-9]{1,64}$/.test(x.extension)
            ? x.extension
            : "unknown",
        )
      : null
    : [];
  const flags = [];
  if (info.mintAuthority)
    flags.push("Mint authority enabled. Additional units may be issued.");
  if (info.freezeAuthority)
    flags.push("Freeze authority enabled. Token accounts may be frozen.");
  if (!extensions || extensions.includes("unknown"))
    flags.push("Token-2022 extension data unavailable.");
  const notices = {
    nonTransferable: "Non-transferable token.",
    transferFeeConfig: "Transfer fees may reduce proceeds.",
    transferHook: "A program may apply additional transfer rules.",
    permanentDelegate: "A permanent delegate may transfer or burn tokens.",
    defaultAccountState: "Check the default account state for restrictions.",
    pausable: "Transfers may be paused.",
    pausableConfig: "Transfers may be paused.",
    scaledUiAmountConfig: "Use unscaled token units.",
    scaledUiAmount: "Use unscaled token units.",
    interestBearingConfig: "Displayed balances may differ from raw units.",
  };
  for (const ext of extensions || [])
    if (Object.hasOwn(notices, ext)) flags.push(notices[ext]);
  const paused = info.extensions?.some?.(
    (x) =>
      ["pausable", "pausableConfig"].includes(x?.extension) &&
      x.state?.paused === true,
  );
  if (paused) flags.push("Transfers currently paused.");
  const reason = paused
    ? "Transfers paused."
    : extensions?.includes("nonTransferable")
      ? "Non-transferable mint."
      : raw > max
        ? "Quantity exceeds token limits."
        : mint !== sol && raw > supply
          ? "Quantity exceeds reported supply."
          : null;
  const checked =
    mint === sol
      ? Promise.resolve(null)
      : evidence(mint, accounts, isAddress, [legacy, token22]).catch(
          () => null,
        );
  const rows = [10, 25, 50, 100].map((pct) => ({
    pct,
    n: (raw * BigInt(pct)) / 100n,
  }));
  async function quote(row) {
    const n = row.n;
    row.sold = display(n, d);
    row.quote =
      reason || !n
        ? { status: "skipped", reason: reason || "Below one atomic unit." }
        : await cached("quote:" + mint + ":" + n, 5000, () =>
            estimate(mint, n),
          );
  }
  await Promise.all([quote(rows[3]), quote(rows[0])]);
  await Promise.all([quote(rows[1]), quote(rows[2])]);
  const first = rows[0],
    full = rows[3];
  let comparison = null;
  if (
    first.quote.status === "quoted" &&
    full.quote.status === "quoted" &&
    first.quote.symbol === full.quote.symbol
  ) {
    const decimals = first.quote.symbol === "USDC" ? 6 : 9;
    const asRaw = (q) => {
      const [a, b = ""] = q.estimated.split(".");
      return BigInt(a + b.padEnd(decimals, "0"));
    };
    const reference = (asRaw(first.quote) * raw) / first.n;
    const diff = reference - asRaw(full.quote);
    comparison = {
      symbol: full.quote.symbol,
      reference: display(reference, decimals),
      gap: (diff < 0n ? "-" : "") + display(diff < 0n ? -diff : diff, decimals),
      gapBps: Number((diff * 10000n) / reference),
    };
  }
  const risk = await checked;
  if (risk?.holders?.largestSystemBps >= 1000)
    flags.push(
      "A sampled system account controls at least 10% of supply. It may be a custodian.",
    );
  if (risk?.holders?.unclassified)
    flags.push(
      "Some sampled authorities could not be classified. Concentration coverage is incomplete.",
    );
  if (risk?.holders?.commonDelegates.length)
    flags.push("Some sampled owners share a transfer delegate.");
  if (risk?.creatorInSample)
    flags.push(
      "The index creator address matches a sampled token authority. This does not identify a person.",
    );
  if (risk?.pool?.change?.deltaBps < 0)
    flags.push(
      "LP supply fell since the previous read. Withdrawals or burns may be involved. Verify pool activity.",
    );
  if (risk?.pool?.burnPercent != null && risk.pool.burnPercent < 100)
    flags.push(
      "Raydium reports less than 100% LP burn for one pool. Check locks and withdrawal rights separately.",
    );
  return {
    mint,
    source,
    risk,
    comparison,
    ladder: rows.map(({ pct, sold, quote }) => ({ pct, sold, ...quote })),
    shareUrl:
      "https://tidebuildlabs.github.io/tide-tools/solana-token-checker.html#" +
      mint,
    slot: context.slot,
    observedAt,
    program: is22 ? "Token-2022" : "SPL Token",
    decimals: d,
    supply: mint === sol ? null : display(supply, d),
    mintAuthority: !!info.mintAuthority,
    freezeAuthority: !!info.freezeAuthority,
    extensions,
    flags,
    size: display(raw, d),
    exit: full.quote,
    warning:
      "Partial checks only. Sample totals include reserves. Concentration alerts only cover identified system accounts. Creator attribution is indexed. LP burn does not establish lock status. No execution guarantee. Estimates exclude network costs and may change.",
  };
}
