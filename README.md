<img src="docs/tide.svg" width="56" alt="Tide Tools wave logo">

# Tide Tools · Solana CLI and MCP server

[Check a Solana token](https://tidebuildlabs.github.io/tide-tools/solana-token-checker.html) · [Open the free calculator](https://tidebuildlabs.github.io/tide-tools/) · [Download the CLI](https://github.com/TideBuildLabs/tide-tools/releases/download/v0.3.0/tide-tools-0.3.0.tgz) · [Offline MCP extension](https://github.com/TideBuildLabs/tide-tools/releases/download/v0.3.0/tide-tools.mcpb)

What happens to your exit price if you sell ten times as much? Compare four sizes from a terminal or ask an MCP client to explain the difference. No wallet, account, API key or package installation required. Offline by default.

## Solana token risk checker and exit quotes

[Check a public mint in the browser](https://tidebuildlabs.github.io/tide-tools/solana-token-checker.html) or use the CLI with Node.js 22+. The example queries one wrapped SOL. Replace the address and the final quantity to check your own size. Omit the quantity for one token.

```sh
npx --yes --package=https://github.com/TideBuildLabs/tide-tools/releases/download/v0.3.0/tide-tools-0.3.0.tgz tide-tools --online token_report So11111111111111111111111111111111111111112 1
```

Read the confirmed slot, supply, mint and freeze controls, reported Token-2022 extensions and selected warnings. The native wrapper has no conventional mint supply. Quantities use unscaled token units with up to nine decimals. Each request asks for an exact-input estimate in USDC (wrapped SOL for USDC input). The threshold assumes 0.5% slippage. No route means unknown proceeds. No warning does not establish safety. Holder concentration and wallet-specific restrictions are outside scope.

## Try the example

Use Node.js 22 or newer. Run a single command with the GitHub release archive. The first run downloads the package.

```sh
npx --yes --package=https://github.com/TideBuildLabs/tide-tools/releases/download/v0.3.0/tide-tools-0.3.0.tgz tide-tools exit_ladder 1000 60000 100
```

For a local installation, download the CLI archive and run `npm install -g --ignore-scripts ./tide-tools-0.3.0.tgz` from its folder. Then try `tide-tools --version`.

To run from source instead, use the commands below.

```sh
git clone https://github.com/TideBuildLabs/tide-tools.git
cd tide-tools
node cli.js exit_ladder 1000 60000 100
node cli.js price_impact 60 117 2
node --test
```

For a hypothetical constant product pool holding 1,000 base and 60,000 quote units, a 100-unit position is worth 6,000 at the initial spot price. The model sells each size independently.

| Size | Sold | Quote units received | Shortfall vs spot |
| --- | ---: | ---: | ---: |
| 10% | 10 | 592.59 | 123 bps |
| 25% | 25 | 1,459.85 | 267 bps |
| 50% | 50 | 2,850.34 | 498 bps |
| 100% | 100 | 5,442.15 | 929 bps |

The pool fee assumption is 25 basis points. The model multiplies input after fees by the quote reserve, then divides by base reserve plus input after fees. It rounds down at nine decimals and truncates basis points. The second command compares 117 received for two units with a reference price of 60. It reports 250 basis points of shortfall.

## Connect an MCP client

[Download the online MCP extension](https://github.com/TideBuildLabs/tide-tools/releases/download/v0.3.0/tide-tools-online.mcpb) for chain queries. Ask your assistant to call `token_report` with `{"mint":"So11111111111111111111111111111111111111112","size":"1"}` and separate on-chain controls from the routing estimate. To enable online mode manually, insert `"--online"` before `"mcp"` in the argument list below.

For offline use, open the downloaded `tide-tools.mcpb` file with a compatible desktop client. Review its permissions before installing. This extension exposes the two offline tools only. For manual configuration, clone the repository first.

Replace the example path with the absolute path to your local checkout. The server uses newline-delimited JSON-RPC over stdio. No web server is started.

```json
{
  "mcpServers": {
    "tide": {
      "command": "node",
      "args": ["/path/to/tide-tools/cli.js", "mcp"]
    }
  }
}
```

Try asking your assistant to use `exit_ladder` with base "1000", quote "60000" and size "100", then explain why the last row loses more. Tool arguments are decimal strings. An MCP client may transmit tool inputs and results to its AI provider.

## Optional read-only Solana tools

```sh
node cli.js --online sol_depth 1
node cli.js --online mint_flags So11111111111111111111111111111111111111112
node cli.js --online mcp
```

Online mode adds three tools. PublicNode receives Solana account addresses. For token reports, Raydium and, on failure, Jupiter receive the mint and quantity. Providers see the network source. Results can be reused for ten seconds per process. A rate limit stops requests until cooldown. Use offline mode if network disclosure is unacceptable.

- `token_report` requests a fresh route separately from the cached mint read. Observation times may differ.
- `sol_depth` samples the two Raydium SOL/USDC vaults at one confirmed slot. Gross balances may include fees and pending settlement.
- `mint_flags` reports whether mint or freeze authority is present. It does not audit Token-2022 extensions, transfer rules, holder concentration or sale restrictions.

Offline estimates exclude routing. Live quotes can change and may omit transfer fees, network costs or latency. They are neither executable quotes nor evidence that a token is safe to sell. Never supply a seed phrase or private key. The tools cannot sign or broadcast transactions.

## Roadmap

- Add examples comparing price shortfall across pool depths.
- Collect compatibility reports for desktop MCP clients and terminal environments.
- Explore CSV import for local, reproducible scenario comparisons.

## Contribute

Share a reproducible example with synthetic numbers in [Issues](https://github.com/TideBuildLabs/tide-tools/issues). Remove wallet addresses, local paths and secrets. Useful contributions include additional test vectors, offline models and MCP interoperability reports.

Licensed under [Apache-2.0](LICENSE).
