#!/usr/bin/env node
import pkg from "./package.json" with { type: "json" };
import { catalog, run } from "./tools.js";
import { createInterface } from "node:readline";
const argv = process.argv.slice(2);
const online = argv[0] === "--online";
if (online) argv.shift();
const [cmd, ...args] = argv;
const tools = catalog(online);
const print = (x) => process.stdout.write(JSON.stringify(x) + "\n");
let initialized = false;
async function rpc(m) {
  const id = m?.id ?? null;
  const fail = (code, message) =>
    print({ jsonrpc: "2.0", id, error: { code, message } });
  if (m?.jsonrpc !== "2.0" || typeof m.method !== "string" || Array.isArray(m))
    return fail(-32600, "Invalid Request");
  if (!Object.hasOwn(m, "id")) return;
  if (!["string", "number"].includes(typeof id))
    return fail(-32600, "Invalid id");
  const send = (result) => print({ jsonrpc: "2.0", id, result });
  if (m.method === "initialize") {
    initialized = true;
    const v = m.params?.protocolVersion;
    return send({
      protocolVersion: [
        "2024-11-05",
        "2025-03-26",
        "2025-06-18",
        "2025-11-25",
      ].includes(v)
        ? v
        : "2025-06-18",
      capabilities: { tools: {} },
      serverInfo: { name: "tide-tools", version: pkg.version },
    });
  }
  if (m.method === "ping") return send({});
  if (!initialized) return fail(-32600, "Initialize first");
  if (m.method === "tools/list") return send({ tools });
  if (m.method !== "tools/call") return fail(-32601, "Unknown method");
  if (!tools.some((t) => t.name === m.params?.name))
    return fail(-32602, "Unknown tool");
  try {
    const data = await run(m.params.name, m.params.arguments, online);
    send({ content: [{ type: "text", text: JSON.stringify(data) }] });
  } catch (e) {
    send({ isError: true, content: [{ type: "text", text: e.message }] });
  }
}
if (cmd === "--version") console.log(pkg.version);
else if (cmd === "mcp") {
  for await (const line of createInterface({
    input: process.stdin,
    crlfDelay: Infinity,
  })) {
    try {
      if (line.length > 16384) throw Error();
      await rpc(JSON.parse(line));
    } catch {
      print({
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "Parse error" },
      });
    }
  }
} else if (!cmd || cmd === "--help") {
  console.log(
    "Usage: tide-tools [--online] mcp | command args\n" +
      tools
        .map(
          (t) =>
            t.name +
            " " +
            t.inputSchema.required.join(" ") +
            (t.name === "evm_report" ? " (" + t.inputSchema.properties.chain.enum.join("|") + ")" : "") +
            (t.name === "token_report" ? " [size]" : ""),
        )
        .join("\n"),
  );
} else {
  try {
    const names =
      online && cmd === "token_report" && args.length === 2
        ? ["mint", "size"]
        : tools.find((t) => t.name === cmd)?.inputSchema.required;
    if (!names || names.length !== args.length)
      throw Error("Invalid command or arguments. Try --help.");
    print(
      await run(
        cmd,
        Object.fromEntries(names.map((k, i) => [k, args[i]])),
        online,
      ),
    );
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
