import { report, sol, usdc } from "./report.js";
const el = (id) => document.getElementById(id);
const put = (id, text) => (el(id).textContent = text);
const item = (tag, text) => {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
};
const reset = () => {
  el("result").hidden = true;
  put("progress", "");
};
el("lookup").oninput = reset;
for (const [id, address] of Object.entries({ sol, usdc }))
  el(id).onclick = () => {
    reset();
    el("mint").value = address;
    el("quantity").value = "1";
    el("check").focus();
  };
el("lookup").onsubmit = async (e) => {
  e.preventDefault();
  const controls = [...e.target.elements, el("sol"), el("usdc")];
  if (el("check").disabled) return;
  reset();
  controls.forEach((x) => (x.disabled = true));
  put("progress", "Reading confirmed mint data and checking available routes…");
  try {
    const data = await report(
      el("mint").value.trim(),
      el("quantity").value.trim(),
    );
    const q = data.exit;
    put(
      "total",
      q.status === "quoted" ? q.estimated + " " + q.symbol : "No estimate",
    );
    put(
      "terms",
      q.status === "quoted"
        ? "For " +
            data.size +
            " tokens · 0.5% slippage threshold " +
            q.threshold +
            " " +
            q.symbol
        : q.reason,
    );
    put(
      "source",
      q.provider ? q.provider + " · " + q.observedAt : "No sale was attempted.",
    );
    const facts = {
      "Mint authority": data.mintAuthority ? "Enabled" : "Revoked",
      "Freeze authority": data.freezeAuthority ? "Enabled" : "Revoked",
      Program: data.program,
      Decimals: data.decimals,
      Supply: data.supply ?? "Native wrapper",
      Extensions:
        data.extensions?.join(", ") ||
        (data.extensions ? "None reported" : "Unknown"),
    };
    el("facts").replaceChildren(
      ...Object.entries(facts).flatMap(([k, v]) => [
        item("dt", k),
        item("dd", v),
      ]),
    );
    el("flags").replaceChildren(
      ...(data.flags.length
        ? data.flags
        : ["No listed control warnings detected. Other risks remain."]
      ).map((x) => item("li", x)),
    );
    put("limits", data.warning);
    put(
      "observed",
      "PublicNode · confirmed slot " +
        data.slot +
        " · " +
        data.observedAt +
        " · " +
        data.mint,
    );
    el("result").hidden = false;
    put("progress", "Check complete. Submit again to refresh the quote.");
  } catch (err) {
    put("progress", err.message);
  } finally {
    controls.forEach((x) => (x.disabled = false));
  }
};
