<img src="docs/tide.svg" width="56" alt="Tide Tools wave logo">

# Tide Tools · Token checks and paper trading across 8 networks

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-tidebuildlabs-tide-tools-d0b329c7/badge.svg)](https://www.tensorblock.co/mcp/servers/github-tidebuildlabs-tide-tools-d0b329c7)

[Choose a network](https://tidebuildlabs.github.io/tide-tools/hub.html) · [Explore markets and paper trading](https://tide-solana-preview.onrender.com/desk) · [Install the CLI or MCP server](https://tidebuildlabs.github.io/tide-tools/solana-mcp-server.html)

Inspect a public token address without connecting a wallet. Compare DEX pools, explore new listings and test simulated strategies in the trading desk.

| Where | What you can check |
| --- | --- |
| [Ethereum](https://tidebuildlabs.github.io/tide-tools/solana-token-checker.html#chain=ethereum) · [Base](https://tidebuildlabs.github.io/tide-tools/solana-token-checker.html#chain=base) · [BNB Chain](https://tidebuildlabs.github.io/tide-tools/solana-token-checker.html#chain=bsc) · [Arbitrum](https://tidebuildlabs.github.io/tide-tools/solana-token-checker.html#chain=arbitrum-one) · [Polygon](https://tidebuildlabs.github.io/tide-tools/solana-token-checker.html#chain=polygon-bor) · [Optimism](https://tidebuildlabs.github.io/tide-tools/solana-token-checker.html#chain=optimism) · [Avalanche](https://tidebuildlabs.github.io/tide-tools/solana-token-checker.html#chain=avalanche-c-chain) | Checks for reported supply, ownership, pause state and standard proxy slots at a specific block. Missing fields stay unknown. |
| [Solana](https://tidebuildlabs.github.io/tide-tools/solana-token-checker.html) | Mint controls, sampled holder concentration and available quotes for four sale sizes. |
| CLI and MCP v0.6.0 | Offline price impact models for any pair of reserves. Optional live checks cover all eight networks. |

[Join Tide Points](https://tide-solana-preview.onrender.com/points) · Earn Tide Points (TP) with daily risk checks, qualifying referrals and approved corrections. Spend 5 TP to monitor five Solana tokens instead of three for 30 days while the page is open. TP has no cash value and cannot be transferred. No airdrop is promised.

**Try an EVM example.** [Load AAVE on Ethereum](https://tidebuildlabs.github.io/tide-tools/solana-token-checker.html#chain=ethereum&address=0x7fc66500c84a76ad7e9c93437bfc5ac33e2ddae9), verify the network and select **Check contract**. This reads token controls. It cannot assess a lending position or guarantee a sale.

**[Why can’t I sell my Solana token?](https://tidebuildlabs.github.io/tide-tools/solana-no-route-found.html)** Start with the symptom. Check missing routes, transfer controls or a failed swap. Compare quotes for 10%, 25%, 50% and 100% of your amount.

**Try it offline** from the repository root with Node.js 22+.

```sh
node cli.js exit_ladder 1000 60000 100
```

The model returns 592.59 quote units for 10 tokens and 5,442.15 for 100. [Change the reserves](https://tidebuildlabs.github.io/tide-tools/#base) to see how depth affects the gap. Synthetic pool, 0.25% fee.

[Agent Hub and eight-network web checks](https://tidebuildlabs.github.io/tide-tools/hub.html) · [Transaction fee checker](https://tidebuildlabs.github.io/tide-tools/solana-transaction-checker.html) · [CLI archive](https://github.com/TideBuildLabs/tide-tools/releases/download/v0.6.0/tide-tools-0.6.0.tgz) · [Offline MCP extension](https://github.com/TideBuildLabs/tide-tools/releases/download/v0.6.0/tide-tools.mcpb)

**[How much USDC could 100,000 BONK return?](https://tidebuildlabs.github.io/tide-tools/bonk-report.html#lookup)** Compare four sale sizes. Edit the amount and choose **Check token** to request estimates from public providers without connecting a wallet.

**Try it in one click.** [Open the checker](https://tidebuildlabs.github.io/tide-tools/solana-token-checker.html) and choose **Check 1 wrapped SOL** to compare four live quotes without connecting a wallet. The request sends public data to external providers.

**Prefer an offline example?** The same 100-token sale returns 5,442.15 in one hypothetical pool and 5,925.89 in another at the same starting price. [Reproduce the difference](https://tidebuildlabs.github.io/tide-tools/price-impact-vs-slippage.html) or [verify the v0.6.0 online MCP extension in the official registry](https://registry.modelcontextprotocol.io/v0.1/servers/io.github.tidebuildlabs-lang%2Ftide-tools/versions/0.6.0).

[Set up the Solana MCP server](https://tidebuildlabs.github.io/tide-tools/solana-mcp-server.html) · [Distinguish a Pump curve from a large holder](https://tidebuildlabs.github.io/tide-tools/pump-bonding-curve-holders.html)

**Try a read-only MCP check.** [Compare six Solana mints](https://tidebuildlabs.github.io/tide-tools/solana-mint-freeze-authority.html) and [repeat the USDC check with mint_flags](https://tidebuildlabs.github.io/tide-tools/solana-mcp-server.html#controls). The [online MCP extension](https://github.com/TideBuildLabs/tide-tools/releases/download/v0.6.0/tide-tools-online.mcpb) sends the public mint to an RPC service. No wallet is required.

## Solana token risk checker and exit quotes

[Check a public mint in the browser](https://tidebuildlabs.github.io/tide-tools/solana-token-checker.html) or use the CLI with Node.js 22+. The example queries one wrapped SOL. Replace the address and the final quantity to check your own size. Omit the quantity for one token.

```sh
npx --yes --package=https://github.com/TideBuildLabs/tide-tools/releases/download/v0.6.0/tide-tools-0.6.0.tgz tide-tools --online token_report So11111111111111111111111111111111111111112 1
```

Read the confirmed slot, supply, mint and freeze controls, reported Token-2022 extensions and selected warnings. The native wrapper has no conventional mint supply. Quantities use unscaled token units with up to nine decimals. Each request asks for an exact-input estimate in USDC (wrapped SOL for USDC input). The threshold assumes 0.5% slippage. No route means unknown proceeds. No warning does not establish safety. The sample can include vaults and exchanges. Wallet-specific restrictions are outside scope.

## Compare position size and holder concentration

[Explore JUP holder concentration](https://tidebuildlabs.github.io/tide-tools/jup-report.html) · [Read USDC freeze controls](https://tidebuildlabs.github.io/tide-tools/usdc-report.html) · [Compare wrapped SOL exits](https://tidebuildlabs.github.io/tide-tools/wsol-report.html)

- `ladder` requests 10%, 25%, 50% and 100% separately. Amounts round down in atomic units. The full estimate stays in `exit`. For example, if selling 10 units returns 20 and 100 returns 192, the small-sale reference is 200 and the gap is 8. Quotes may use different routes and times.
- `risk.holders` rechecks up to eight RugCheck candidate accounts and mint supply in a single confirmed RPC read. Groups reflect token-account owners and shared active delegates. They cannot identify a common person or establish global rankings.
- `risk.creator` and `indexedOtherMints` are index leads. When possible, the tool checks three recent signatures for transactions the candidate signed that also initialized another mint. A co-signature does not prove authorship. Missing data stays unknown.
- `risk.pool` compares a Raydium standard pool lead with its on-chain LP mint supply. Burn percentage comes from Raydium. It cannot prove a lock or predict withdrawals. Wrapped SOL skips this supplemental analysis.
- `shareUrl` carries the mint only. The recipient can request a new report without disclosing the original position. No stored snapshot or tracking service is needed.

## Why a curve reserve can look like a whale

A new mint may initially have a single funded token account. Tide checks the account authority against the Pump program and the bonding curve data header. The sampled total includes inventory, while the 10% concentration alert only applies to identified system accounts. A missing authority response remains unclassified. No alert establishes safety. Creator activity checks support transaction versions through v1.

[Explore BONK](https://tidebuildlabs.github.io/tide-tools/bonk-report.html) · [USDT](https://tidebuildlabs.github.io/tide-tools/usdt-report.html) · [JitoSOL](https://tidebuildlabs.github.io/tide-tools/jitosol-report.html)

## Try the example

Use Node.js 22 or newer. Run a single command with the GitHub release archive. The first run downloads the package.

```sh
npx --yes --package=https://github.com/TideBuildLabs/tide-tools/releases/download/v0.6.0/tide-tools-0.6.0.tgz tide-tools exit_ladder 1000 60000 100
```

For a local installation, download the CLI archive and run `npm install -g --ignore-scripts ./tide-tools-0.6.0.tgz` from its folder. Then try `tide-tools --version`.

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

[Download the online MCP extension](https://github.com/TideBuildLabs/tide-tools/releases/download/v0.6.0/tide-tools-online.mcpb) for chain queries. Ask your assistant to call `token_report` with `{"mint":"So11111111111111111111111111111111111111112","size":"1"}` and separate on-chain controls from the routing estimate. To enable online mode manually, insert `"--online"` before `"mcp"` in the argument list below.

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

## Read-only EVM checks

```sh
tide-tools --online evm_report ethereum 0x7fc66500c84a76ad7e9c93437bfc5ac33e2ddae9
```

In the online MCP extension call `evm_report` with `{"chain":"ethereum","address":"0x7fc66500c84a76ad7e9c93437bfc5ac33e2ddae9"}`.
Choose `ethereum`, `base`, `bsc`, `arbitrum-one`, `polygon-bor`, `optimism` or `avalanche-c-chain` explicitly. The same address can identify different assets.
The client checks the chain ID and reads one block in two RPC batches. Repeated requests in one process may reuse a snapshot for 30 seconds. Contract replies may mislead. Holder analysis and exit quotes are Solana features.

## Optional read-only Solana tools

```sh
node cli.js --online sol_depth 1
node cli.js --online mint_flags So11111111111111111111111111111111111111112
node cli.js --online mcp
```

Online mode adds four tools. EVM addresses go to PublicNode. PublicNode and the Solana public RPC fallback receive account queries. RugCheck and Raydium receive public mints. Raydium and optionally Jupiter receive sale sizes. Providers see the network source. Within a process, mint reads are cached for ten seconds, quotes for five seconds and index leads for up to two minutes. The client coalesces matching requests and backs off on rate limits. Use offline mode if network disclosure is unacceptable.

- `token_report` requests independent routes separately from the cached mint read. Observation times may differ.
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
