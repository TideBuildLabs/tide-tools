import { inspectToken, networks } from "./docs/evm.js";
import { check, amount, scale, units, dec, ladder } from "./docs/model.js";
import { accounts, legacy, token22, usdc, sol, report } from "./docs/report.js";
const vaults = [
  "DQyrAcCrDXQ7NeoqGgDCZwBvWDcYmFCjSb9JtteuvPpz",
  "HLmqeL62xR1QoZ1HKKbXRrdN1p3phKpxRMb2VVopvBBz",
];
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
            "token_report",
            "Four independent exit quotes, sampled holder controls, creator activity, LP burn and a mint-only link. Sends addresses to PublicNode or Solana RPC, RugCheck and Raydium. Quote sizes go to Raydium and possibly Jupiter.",
            {
              mint: {
                type: "string",
                pattern: "^[1-9A-HJ-NP-Za-km-z]{32,44}$",
              },
              size: amount,
            },
          ],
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
          [
            "evm_report",
            "Check ERC-20 supply, owner, pause state and ERC-1967 slots at one block. Sends the public contract to PublicNode. No exit quotes or safety guarantees.",
            {
              chain: { type: "string", enum: Object.keys(networks) },
              address: { type: "string", pattern: "^0x[0-9a-fA-F]{40}$" },
            },
          ],
        ]
      : []),
  ].map(([name, description, properties]) => ({
    name,
    description,
    inputSchema:
      name === "token_report"
        ? { ...schema(properties), required: ["mint"] }
        : schema(properties),
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint:
        name === "token_report" ||
        name === "evm_report" ||
        name === "sol_depth" ||
        name === "mint_flags",
    },
  }));
}
export async function run(name, args, online = false) {
  const t = catalog(online).find((x) => x.name === name);
  check(
    t &&
      args &&
      typeof args === "object" &&
      !Array.isArray(args) &&
      Object.keys(args).every((k) =>
        Object.hasOwn(t.inputSchema.properties, k),
      ),
  );
  for (const [k, v] of Object.entries(t.inputSchema.properties))
    if (t.inputSchema.required.includes(k) || Object.hasOwn(args, k))
      check(
        Object.hasOwn(args, k) &&
          typeof args[k] === "string" &&
          (v.enum ? v.enum.includes(args[k]) : new RegExp(v.pattern).test(args[k])),
      );
  if (name === "evm_report") return inspectToken(args.chain, args.address);
  if (name === "token_report") return report(args.mint, args.size);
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
