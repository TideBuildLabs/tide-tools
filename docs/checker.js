import { count } from "./usage.js";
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
    el("lookup").requestSubmit();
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
    renderEvidence(data);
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
            (data.size === "1" ? " token" : " tokens") +
            " · 0.5% slippage threshold " +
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
      data.source +
        " · confirmed slot " +
        data.slot +
        " · " +
        data.observedAt +
        " · " +
        data.mint,
    );
    el("result").hidden = false;
    count("report");
    put("progress", "Check complete. Quotes can be reused for five seconds.");
  } catch (err) {
    put("progress", err.message);
    if (el("mint").value.trim().length >= 32)
      el("progress").append(
        " ",
        Object.assign(document.createElement("a"), {
          href: "price-impact-vs-slippage.html",
          textContent: "Explore a worked example without a live quote →",
        }),
      );
  } finally {
    controls.forEach((x) => (x.disabled = false));
  }
};

function prefill() {
  const candidate = document.body.dataset.mint || location.hash.slice(1) || "";
  if (!el("check").disabled) {
    reset();
    el("quantity").value = el("quantity").defaultValue;
    el("mint").value = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(candidate)
      ? candidate
      : "";
    if (el("mint").value)
      put(
        "progress",
        "Mint loaded. Check the address and choose Check token to request current data.",
      );
  }
}
prefill();
window.addEventListener("hashchange", () => {
  if (!location.hash || location.hash.length >= 33) prefill();
});
function renderEvidence(data) {
  const risk = data.risk,
    h = risk?.holders,
    p = risk?.pool;
  const pct = (bps) => (bps / 100).toFixed(2) + "%";
  const q = data.comparison;
  put(
    "difference",
    q
      ? "At the 10% unit rate, the full position would return " +
          q.reference +
          " " +
          q.symbol +
          ". Reference minus full quote: " +
          q.gap +
          " " +
          q.symbol +
          "."
      : "Comparison unavailable without both the small and full quote.",
  );
  el("quotes").replaceChildren(
    ...data.ladder.map((row) => {
      const tr = item("tr", "");
      tr.append(
        ...[
          row.pct + "%",
          row.sold,
          row.status === "quoted"
            ? row.estimated + " " + row.symbol
            : row.reason,
          row.provider
            ? row.provider + " · " + row.observedAt.slice(11, 19)
            : "—",
        ].map((x) => item("td", x)),
      );
      return tr;
    }),
  );
  put(
    "sample",
    h
      ? h.accounts +
          " verified accounts · " +
          pct(h.shareBps) +
          " of supply · " +
          h.owners.length +
          " owners · slot " +
          risk.slot +
          " via " +
          risk.source
      : "Holder sample unavailable. No concentration inference.",
  );
  const lines = [];
  const names = {
    system: "System account",
    "pump-curve": "Pump curve reserve",
    program: "Program-controlled",
    incinerator: "Incinerator",
    unclassified: "Unclassified",
  };
  if (h)
    el("sample").append(
      " · includes reserves. Largest sampled system account " +
        (h.largestSystemBps === null ? "unknown" : pct(h.largestSystemBps)) +
        ". " +
        (h.authoritySlot
          ? "Authority check at slot " + h.authoritySlot + "."
          : "Authority lookup unavailable."),
    );
  if (h) {
    for (const o of h.owners)
      lines.push(
        names[o.kind] +
          (o.kind === "pump-curve"
            ? o.complete
              ? " (complete)"
              : " (active)"
            : "") +
          " · " +
          pct(o.shareBps) +
          " · " +
          o.accounts +
          " account(s) · " +
          o.owner,
      );
    for (const x of h.commonDelegates)
      lines.push(
        "Shared delegate for " + x.owners.length + " owners · " + x.delegate,
      );
  }
  el("owners").replaceChildren(...lines.map((t) => item("li", t)));
  put(
    "creator",
    risk?.creator
      ? "Creator candidate from RugCheck · " +
          risk.creator +
          (risk.creatorInSample ? " · also a sampled owner" : "")
      : "Creator attribution unavailable.",
  );
  const history = risk?.history;
  put(
    "history",
    history
      ? "Checked " +
          history.inspected +
          " recent signed or related transactions. Other mint initializations co-signed: " +
          history.otherMints.length +
          "."
      : "Recent initialization history unavailable.",
  );
  el("other").replaceChildren(
    ...[
      ...(risk?.indexedOtherMints || []).map((a) => "Index lead · " + a),
      ...(history?.otherMints || []).map(
        (x) => "Signed initialization · " + x.address + " · " + x.signature,
      ),
    ].map((t) => item("li", t)),
  );
  put(
    "pool",
    p
      ? "Raydium standard pool · " +
          p.id +
          " · indexed LP burn " +
          (p.burnPercent === null ? "unknown" : p.burnPercent + "%") +
          " · LP supply " +
          p.lpRawSupply +
          " atomic units at slot " +
          risk.slot +
          "."
      : "No verified standard pool sample. Withdrawal exposure unknown.",
  );
  if (p)
    el("pool").append(
      p.change
        ? " Net LP supply change since slot " +
            p.change.fromSlot +
            " is " +
            p.change.deltaAtomic +
            " atomic units."
        : " Check again after ten seconds in this tab to compare LP supply.",
    );
  el("share").href = data.shareUrl;
  put("copyState", "");
}
el("copyLink").onclick = async () => {
  try {
    await navigator.clipboard.writeText(el("share").href);
    put("copyState", "Mint link copied.");
    count("copy");
  } catch {
    put("copyState", el("share").href);
  }
};

const nativeShare = el("nativeShare");
if (nativeShare && typeof navigator.share === "function") {
  nativeShare.hidden = false;
  nativeShare.onclick = async () => {
    const url = el("share").href;
    try {
      await navigator.share({ title: "Tide Tools · Solana mint check", url });
    } catch (error) {
      if (error.name !== "AbortError")
        put("copyState", "Use Copy mint link instead.");
    }
  };
}
