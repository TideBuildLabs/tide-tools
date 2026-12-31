import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { catalog, run } from "./tools.js";
test("offline ladder, impact, dust and validation", async () => {
  const input = { base: "1000", quote: "60000", size: "100" };
  const d = await run("exit_ladder", input);
  assert.deepEqual(
    d.rows.map((x) => x.lossBps),
    [123, 267, 498, 929],
  );
  assert.equal(
    (await run("exit_ladder", { ...input, size: "0.000000001" })).rows[0]
      .unknown,
    true,
  );
  assert.equal(
    (await run("price_impact", { reference: "60", size: "2", received: "117" }))
      .shortfallBps,
    "250",
  );
  for (const size of ["0", "1e9", "-1", 1, "1.0000000001"])
    await assert.rejects(run("exit_ladder", { ...input, size }));
  await assert.rejects(run("exit_ladder", { ...input, extra: true }));
  await assert.rejects(run("mint_flags", { mint: "bad" }));
  assert.equal(catalog().length, 2);
});
test("stdio handshake and invocation including invalid requests", () => {
  const messages = [
    { id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } },
    { method: "notifications/initialized" },
    { id: 2, method: "tools/list" },
    {
      id: 3,
      method: "tools/call",
      params: {
        name: "exit_ladder",
        arguments: { base: "1000", quote: "60000", size: "100" },
      },
    },
    {
      id: 4,
      method: "tools/call",
      params: { name: "sol_depth", arguments: { size: "1" } },
    },
    {
      id: 5,
      method: "tools/call",
      params: { name: "exit_ladder", arguments: {} },
    },
  ];
  const input =
    messages.map((m) => JSON.stringify({ jsonrpc: "2.0", ...m })).join("\n") +
    "\n";
  const p = spawnSync(process.execPath, ["cli.js", "mcp"], {
    input,
    encoding: "utf8",
    timeout: 5000,
  });
  assert.equal(p.status, 0);
  const lines = p.stdout
    .trim()
    .split("\n")
    .map((x) => JSON.parse(x));
  assert.deepEqual(
    lines.map((x) => x.id),
    [1, 2, 3, 4, 5],
  );
  assert.equal(lines[0].result.protocolVersion, "2025-06-18");
  assert.equal(lines[1].result.tools.length, 2);
  assert.equal(JSON.parse(lines[2].result.content[0].text).rows.length, 4);
  assert.equal(lines[3].error.code, -32602);
  assert.equal(lines[4].result.isError, true);
});
test("online mode uses fixed read-only RPC and reuses fresh data", async (t) => {
  const original = global.fetch;
  t.after(() => {
    global.fetch = original;
  });
  let calls = 0;
  global.fetch = async (url, opts) => {
    calls++;
    assert.equal(url, "https://solana-rpc.publicnode.com");
    const { method, params } = JSON.parse(opts.body);
    assert.equal(method, "getMultipleAccounts");
    const owner = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
    const value =
      params[0].length === 1
        ? [
            {
              owner,
              data: {
                parsed: {
                  type: "mint",
                  info: {
                    isInitialized: true,
                    mintAuthority: null,
                    freezeAuthority: "enabled",
                  },
                },
              },
            },
          ]
        : [
            "So11111111111111111111111111111111111111112",
            "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
          ].map((mint, i) => ({
            owner,
            data: {
              parsed: {
                type: "account",
                info: {
                  state: "initialized",
                  mint,
                  tokenAmount: {
                    amount: i ? "60000000000" : "1000000000000",
                    decimals: i ? 6 : 9,
                  },
                },
              },
            },
          }));
    return Response.json({ result: { context: { slot: 100 }, value } });
  };
  const m = await run(
    "mint_flags",
    { mint: "So11111111111111111111111111111111111111112" },
    true,
  );
  assert.equal(m.freezeAuthority, true);
  assert.equal(m.mintAuthority, false);
  const results = await Promise.all(
    ["1", "2"].map((size) => run("sol_depth", { size }, true)),
  );
  assert.equal(results[0].usdc, "60000.000000000");
  assert.equal(calls, 2);
});

test("offline extension exposes only the two local calculators and matches the package", async () => {
  const { readFileSync } = await import("node:fs");
  const read = (p) => JSON.parse(readFileSync(p, "utf8"));
  const manifest = read("manifest.json");
  const pkg = read("package.json");
  assert.equal(manifest.version, pkg.version);
  assert.deepEqual(
    manifest.tools.map((t) => t.name),
    catalog(false).map((t) => t.name),
  );
  assert.deepEqual(manifest.server.mcp_config.args, [
    "${__dirname}/cli.js",
    "mcp",
  ]);
  assert.equal(
    spawnSync(process.execPath, ["cli.js", "--version"], {
      encoding: "utf8",
    }).stdout.trim(),
    pkg.version,
  );
  assert.ok(pkg.files.includes("docs/model.js"));
});
test("online manifest matches optional-size report and offline mode refuses network", async () => {
  const { readFileSync } = await import("node:fs");
  const m = JSON.parse(readFileSync("manifest-online.json"));
  assert.deepEqual(
    m.tools.map((t) => t.name),
    catalog(true).map((t) => t.name),
  );
  assert.equal(m.version, JSON.parse(readFileSync("package.json")).version);
  assert.deepEqual(m.server.mcp_config.args, [
    "${__dirname}/cli.js",
    "--online",
    "mcp",
  ]);
  assert.deepEqual(
    catalog(true).find((t) => t.name === "token_report").inputSchema.required,
    ["mint"],
  );
  await assert.rejects(
    run("token_report", {
      mint: "So11111111111111111111111111111111111111112",
    }),
  );
});
test("mint checks, exact amounts, quote validation and fallback", async (t) => {
  const { legacy, usdc, sol } = await import("./docs/report.js");
  const original = global.fetch;
  t.after(() => (global.fetch = original));
  let calls = 0;
  global.fetch = async (url, opts) => {
    calls++;
    if (opts.body)
      return Response.json({
        result: {
          context: { slot: 42 },
          value: [
            {
              owner: legacy,
              data: {
                parsed: {
                  type: "mint",
                  info: {
                    isInitialized: true,
                    decimals: 6,
                    supply: "18000000000000000000",
                    mintAuthority: sol,
                    freezeAuthority: null,
                  },
                },
              },
            },
          ],
        },
      });
    const u = new URL(url);
    const q = {
      inputMint: usdc,
      outputMint: sol,
      otherAmountThreshold: "9900000",
      routePlan: [{}],
    };
    if (u.hostname === "transaction-v1.raydium.io")
      return Response.json({
        success: true,
        data: { ...q, inputAmount: "99", outputAmount: "10000000" },
      });
    return Response.json({
      ...q,
      inAmount: u.searchParams.get("amount"),
      outAmount: "10000000",
      swapMode: "ExactIn",
    });
  };
  const request = (args) => run("token_report", { mint: usdc, ...args }, true);
  await assert.rejects(request({ mint: "1".repeat(44) }));
  await assert.rejects(request({ size: "0" }));
  await assert.rejects(request({ url: "bad" }));
  assert.equal(calls, 0);
  const a = await request({});
  assert.equal(a.size, "1");
  assert.equal(a.exit.provider, "Jupiter");
  assert.equal(a.exit.estimated, "0.01");
  assert.equal(a.supply, "18000000000000");
  assert.equal(a.mintAuthority, true);
  await assert.rejects(request({ size: "0.0000001" }));
  assert.equal(
    (await request({ size: "18000000000001" })).exit.status,
    "skipped",
  );
  assert.deepEqual(
    a.ladder.map((x) => x.sold),
    ["0.1", "0.25", "0.5", "1"],
  );
  assert.equal(a.comparison.gap, "0.09");
  assert.equal(a.shareUrl.split("#")[1], usdc);
  assert.equal(calls, 11);
  global.fetch = async () => Response.json({}, { status: 503 });
  const reused = await request({ size: "0.5" });
  assert.equal(reused.exit.status, "quoted");
  const partial = await request({ size: "0.7" });
  assert.equal(partial.exit.status, "unavailable");
  assert.equal(partial.slot, 42);
  assert.equal(partial.exit.estimated, undefined);
});
test("Token-2022 restrictions prevent a misleading quote", async (t) => {
  const original = global.fetch;
  t.after(() => (global.fetch = original));
  const { token22 } = await import("./docs/report.js");
  let calls = 0;
  global.fetch = async () => {
    calls++;
    return Response.json({
      result: {
        context: { slot: 12 },
        value: [
          {
            owner: token22,
            data: {
              parsed: {
                type: "mint",
                info: {
                  decimals: 0,
                  isInitialized: true,
                  supply: "100",
                  mintAuthority: null,
                  freezeAuthority: null,
                  extensions: [
                    { extension: "nonTransferable" },
                    { extension: "transferHook" },
                  ],
                },
              },
            },
          },
        ],
      },
    });
  };
  const r = await run("token_report", { mint: token22 }, true);
  assert.equal(r.exit.status, "skipped");
  assert.equal(r.flags.length, 2);
  assert.equal(calls, 3);
  assert.ok(r.ladder.every((x) => x.status === "skipped"));
});
test("sample groups owners and shared delegates, excludes unrelated balances", async () => {
  const { groupAccounts } = await import("./docs/evidence.js");
  const row = (owner, amount, mint = "a") => ({
    owner: "program",
    data: {
      parsed: {
        type: "account",
        info: {
          mint,
          owner,
          state: "initialized",
          tokenAmount: { amount },
          delegate: "delegate",
          delegatedAmount: { amount: "1" },
        },
      },
    },
  });
  const rows = [
    row("one", "30"),
    row("one", "20"),
    row("two", "10"),
    row("other", "90", "b"),
  ];
  const g = groupAccounts("a", rows, 100n, "program", Boolean);
  assert.equal(g.accounts, 3);
  assert.equal(g.shareBps, 6000);
  assert.deepEqual(g.owners[0], { owner: "one", accounts: 2, shareBps: 5000 });
  assert.equal(g.commonDelegates[0].owners.length, 2);
  assert.equal(groupAccounts("a", rows, 5n, "program", Boolean), null);
});
test("history accepts only successful signed transactions with token initialization", async () => {
  const { initializedBy } = await import("./docs/evidence.js");
  const signer = { pubkey: "candidate", signer: true };
  const tx = {
    meta: {
      err: null,
      innerInstructions: [
        {
          instructions: [
            {
              programId: "token",
              parsed: { type: "initializeMint2", info: { mint: "other" } },
            },
          ],
        },
      ],
    },
    transaction: { message: { accountKeys: [signer] } },
  };
  const result = () => initializedBy(tx, "candidate", ["token"], Boolean);
  assert.deepEqual(result(), ["other"]);
  signer.signer = false;
  assert.deepEqual(result(), []);
  signer.signer = true;
  tx.meta.err = {};
  assert.deepEqual(result(), []);
});
test("RPC coalesces simultaneous reads, respects retry-after and uses fallback", async (t) => {
  const { rpc } = await import("./docs/evidence.js");
  const original = global.fetch;
  t.after(() => (global.fetch = original));
  const calls = [];
  global.fetch = async (url) => {
    calls.push(url);
    return url.includes("publicnode")
      ? Response.json({}, { status: 429, headers: { "retry-after": "60" } })
      : Response.json({ result: [1] });
  };
  const [x, y] = await Promise.all([
    rpc("getSignaturesForAddress", ["example"]),
    rpc("getSignaturesForAddress", ["example"]),
  ]);
  assert.deepEqual(x, y);
  assert.equal(x.source, "api.mainnet-beta.solana.com");
  await rpc("getSignaturesForAddress", ["another"]);
  assert.equal(calls.length, 3);
  assert.equal(calls.filter((x) => x.includes("publicnode")).length, 1);
});
test("LP supply compares only newer slots and preserves exact differences", async () => {
  const { lpChange } = await import("./docs/evidence.js");
  assert.equal(lpChange("pool", 55, "10000000000000000000"), null);
  assert.equal(lpChange("pool", 54, "999"), null);
  const fresh = lpChange("pool", 60, "8999999999999999999");
  assert.equal(fresh.deltaAtomic, "-1000000000000000001");
  assert.equal(fresh.deltaBps, -1000);
  assert.deepEqual(lpChange("pool", 60, "8999999999999999999"), fresh);
});

test("separate Pump inventory and program accounts from concentration signals", async () => {
  const { classifyOwners } = await import("./docs/evidence.js");
  const pump = "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P";
  const sys = "11111111111111111111111111111111";
  const data = Buffer.alloc(206);
  data.write("17b7f83760d8ac60", "hex");
  const curve = { owner: pump, data: [data.toString("base64"), "base64"] };
  const h = {
    owners: ["curve", "wallet", "unknown", "program"].map((owner, i) => ({
      owner,
      shareBps: [8500, 1100, 100, 300][i],
    })),
  };
  classifyOwners(h, [
    curve,
    { owner: sys, space: 0 },
    null,
    { ...curve, owner: "another" },
  ]);
  assert.deepEqual(
    h.owners.map((x) => x.kind),
    ["pump-curve", "system", "unclassified", "program"],
  );
  assert.equal(h.largestSystemBps, 1100);
  const only = { owners: [{ owner: "curve", shareBps: 10000 }] };
  classifyOwners(only, [curve]);
  assert.equal(only.largestSystemBps, null);
  assert.equal(only.owners[0].complete, false);
});
test("history reads version one and keeps creator co-signatures distinct", async (t) => {
  const { history } = await import("./docs/evidence.js");
  const previous = global.fetch;
  t.after(() => (global.fetch = previous));
  global.fetch = async (_, options) => {
    const { method, params } = JSON.parse(options.body);
    if (method === "getSignaturesForAddress")
      return Response.json({
        result: [{ signature: "2".repeat(88), err: null }],
      });
    if (params[1].maxSupportedTransactionVersion !== 1)
      return Response.json({ error: { code: -32015 } });
    return Response.json({
      result: {
        version: 1,
        meta: { err: null },
        transaction: {
          message: {
            accountKeys: [{ pubkey: "signer", signer: true }],
            instructions: [
              {
                programId: "token",
                parsed: { type: "initializeMint2", info: { mint: "second" } },
              },
            ],
          },
        },
      },
    });
  };
  const h = await history("signer", "first", ["token"], Boolean);
  assert.equal(h.otherMints[0].address, "second");
});

import { inspectToken, networks } from "./docs/evm.js";
const address = networks.ethereum[2];
const word = n => "0x" + BigInt(n).toString(16).padStart(64, "0");
function fixture(chain, results, chainId = networks[chain][0]) {
  return async (url, payload) => {
    assert.equal(url, "https://" + chain + "-rpc.publicnode.com");
    const first = payload.length === 2;
    if (!first) {
      assert.equal(payload.length, 8);
      for (const call of payload) assert.equal(call.params.at(-1), "0xabc");
    }
    const values = first ? ["0x" + chainId.toString(16), "0xabc"] : results;
    return values.map((result,id)=>({result,id,jsonrpc:"2.0"})).reverse();
  };
}
test("EVM snapshots use one block and exact supply on all seven networks", async () => {
  assert.equal(Object.keys(networks).length,7);
  for (const chain of Object.keys(networks)) {
    const send = fixture(chain, ["0x60",word(10n**36n+1n),word(18),word(0),word(1),word(2),word(0),word(0)]);
    const r = await inspectToken(chain,address,send);
    assert.equal(r.block,"2748");
    assert.equal(r.facts["Total supply"],"1000000000000000000.000000000000000001");
    assert.equal(r.facts["Paused · paused()"],"Yes");
    assert.equal(r.flags.length,2);
  }
});
test("reject wrong chain, empty code, duplicate IDs and malformed decimals",async()=>{
  for(const send of [
    fixture("ethereum",[],56),
    fixture("ethereum",["0x",word(1),word(1)]),
    fixture("ethereum",["0x60",word(1),word(256)]),
    async (...args)=>{const rows=await fixture("ethereum",[])(...args);return [...rows,rows[0]]},
  ]) await assert.rejects(inspectToken("ethereum",address,send));
  const r = await inspectToken("ethereum",address,fixture("ethereum",["0x60",word(1),word(0),null,word(2)]));
  assert.equal(r.facts["Paused · paused()"],"Unknown");
  assert.equal(r.facts["Owner · owner()"],"Unknown");
  assert.match(r.flags[0],/Unknown/);
});
test("online opt-in, coalescing and provider-specific cooldown",async t=>{
  let requests=0;
  t.mock.method(globalThis,"fetch",async(url,opts)=>{
    requests++;
    if(url.includes("bsc-")) return new Response("",{status:429});
    const rows=await fixture("base",["0x60",word(2),word(0)])(url,JSON.parse(opts.body));
    return Response.json(rows);
  });
  const args={chain:"base",address};
  await assert.rejects(run("evm_report",args,false));
  await assert.rejects(run("evm_report",{...args,chain:"__proto__"},true));
  await assert.rejects(run("evm_report",{...args,address:"0x00"},true));
  assert.equal(requests,0);
  for(let i=0;i<2;i++) await assert.rejects(run("evm_report",{chain:"bsc",address},true));
  assert.equal(requests,1);
  await Promise.all([1,2].map(()=>run("evm_report",args,true)));
  await run("evm_report",args,true);
  assert.equal(requests,3);
});
