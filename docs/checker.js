import { decimal, inspectToken, networks } from "./evm.js";
export { inspectToken, networks };
import { count } from "./usage.js";
import { report, sol, usdc } from "./report.js";
const el = (id) => document.getElementById(id);
const put = (id, text) => (el(id).textContent = text);
const item = (tag, text) => {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
};
if (el("lookup")) initChecker();
function initChecker() {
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
  if(el("networkList") && /^0x/i.test(el("mint").value.trim())){
    put("networkHint","Choose the correct network above for this 0x address.");
    return;
  }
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
    offerHistory(data);
    offerCard(data);
    shareReport(data,el("result"));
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
  if (!q && data.ladder.some(row => row.status === "unavailable")) {
    const sizes = data.ladder.filter(row => row.status === "quoted").map(row => row.pct + "%");
    const fullMissing = data.ladder.some(row => row.pct === 100 && row.status === "unavailable");
    const message = !sizes.length
      ? "No verified quotes. A provider limit or network error can also cause this."
      : "Quotes returned for " + sizes.join(", ") + ". " +
        (fullMissing ? "No 100% quote. Do not scale up a smaller estimate."
          : "Check the missing rows before comparing sizes.");
    put("difference", message);
    const help = item("a", "Troubleshoot missing quotes →");
    help.href = "solana-no-route-found.html";
    el("difference").append(" ", help);
  }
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

}

import { rpc } from "./evidence.js";

function inspectTransaction(tx, signature) {
  const meta = tx?.meta, msg = tx?.transaction?.message;
  const payer = msg?.accountKeys?.[0]?.pubkey;
  const amounts = [meta?.preBalances?.[0], meta?.postBalances?.[0], meta?.fee];
  if (!payer || tx.transaction.signatures?.[0] !== signature ||
      !amounts.every(n => Number.isSafeInteger(n) && n >= 0) ||
      !Number.isSafeInteger(tx.slot) || meta.err === undefined)
    throw Error("Incomplete or mismatched transaction. Cannot reconcile.");
  const [start, end, fee] = amounts.map(BigInt);
  const fmt = n => decimal(n, 9) + " SOL";
  const rows = [
    ["Fee payer", payer],
    ["Before", fmt(start)], ["After", fmt(end)],
    ["Net change", fmt(end - start)],
    ["Network fee including priority", fmt(fee)],
    ["Change excluding network fee", fmt(end - start + fee)],
  ];
  let message = "Network fee is included in the net change. Platform fees and actual slippage cannot be isolated from the balance alone.";
  if (meta.err !== null) {
    const error = meta.err?.InstructionError;
    const reason = error?.[1] ?? meta.err;
    const known = { InsufficientFundsForFee: "Insufficient SOL for fees.",
      BlockhashNotFound: "Blockhash unavailable or expired.",
      ComputationalBudgetExceeded: "Compute budget exceeded.",
      InsufficientFunds: "An instruction reported insufficient funds.",
      AccountInUse: "Account already in use." };
    message = (Array.isArray(error) ? "Instruction " + (error[0] + 1) + " failed. " : "") +
      (typeof reason === "string" && Object.hasOwn(known, reason) ? known[reason] :
       Number.isInteger(reason?.Custom) ? "Program-specific error " + reason.Custom + ". Check the program before interpreting it." :
       "Exact cause unresolved. See the transaction log.");
  } else {
    const net = new Map();
    for (const [list, sign] of [[meta.preTokenBalances, -1n], [meta.postTokenBalances, 1n]]) {
      for (const b of list || []) {
        if (b.owner !== payer) continue;
        const { decimals, amount } = b.uiTokenAmount;
        if (!Number.isInteger(decimals) || decimals < 0 || decimals > 255 || !/^\d{1,20}$/.test(amount))
          throw Error("Incomplete token data.");
        const v = net.get(b.mint) || { decimals, units: 0n };
        if (v.decimals !== decimals) throw Error("Token decimals mismatch.");
        v.units += sign * BigInt(amount);
        net.set(b.mint, v);
      }
    }
    for (const [mint, v] of net)
      if (v.units) rows.push(["Token change · " + mint, decimal(v.units, v.decimals)]);
    const instructions = [...(msg.instructions || []),
      ...(meta.innerInstructions || []).flatMap(group => group.instructions || [])];
    for (const ix of instructions) {
      const p = ix.parsed, info = p?.info;
      if (ix.program !== "system" || info?.source !== payer ||
          !Number.isSafeInteger(info.lamports)) continue;
      if (p.type === "createAccount" || p.type === "createAccountWithSeed")
        rows.push(["Account funding · may include rent deposit", fmt(BigInt(info.lamports))]);
      if (p.type === "transfer")
        rows.push(["SOL transfer · " + info.destination, fmt(BigInt(info.lamports))]);
    }
    message += " Token changes cover reported fee-payer accounts only. Transfers and deposits are details, not extra deductions.";
  }
  return { rows, message, outcome: meta.err === null ? "Confirmed · Success" : "Confirmed · Failed" };
}

if (el("receipt")) {
  el("signature").oninput = () => {
    el("receiptResult").hidden = true;
    put("state", "");
  };
  el("receipt").onsubmit = async event => {
    event.preventDefault();
    if (el("inspect").disabled) return;
    el("receiptResult").hidden = true;
    const sig = el("signature").value.trim();
    if (!/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(sig))
      return put("state", "Enter a public Solana transaction signature.");
    el("inspect").disabled = el("signature").disabled = true;
    put("state", "Looking up confirmed transaction…");
    try {
      const {result, source} = await rpc("getTransaction", [sig,
        { commitment: "confirmed", encoding: "jsonParsed", maxSupportedTransactionVersion: 1 }], 0);
      const {rows, message, outcome} = inspectTransaction(result, sig);
      put("outcome", outcome);
      put("diagnosis", message);
      el("changes").replaceChildren(...rows.flatMap(([k,v]) => [item("dt", k), item("dd", v)]));
      put("receiptSource", source + " · Slot " + result.slot);
      put("state", "");
      el("receiptResult").hidden = false;
    } catch {
      put("state", "No verified result. Check the signature or retry later. The transaction may be pending or the provider unavailable.");
    } finally {
      el("inspect").disabled = el("signature").disabled = false;
    }
  };
}

const historyKey = "tide-tools:checks:1";
function loadChecks() {
  try {
    const checks = JSON.parse(localStorage.getItem(historyKey));
    return Array.isArray(checks) ? checks.filter(x =>
      /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(x?.mint) &&
      /^\d{1,20}(\.\d{1,9})?$/.test(x.size) &&
      ["SOL","USDC","wSOL"].includes(x.symbol) && Number.isFinite(Date.parse(x.time)) &&
      /^\d{1,25}(\.\d{1,9})?$/.test(x.amount)).slice(0, 5) : [];
  } catch { return []; }
}
function button(label, fn) {
  const b = item("button", label);
  b.type = "button";
  b.onclick = fn;
  return b;
}
function showChecks() {
  const panel = el("savedChecks");
  const records = loadChecks().filter(x => !document.body.dataset.mint || document.body.dataset.mint === x.mint);
  panel.replaceChildren();
  panel.hidden = !records.length;
  if (!records.length) return;
  panel.append(item("h2","Saved on this browser"));
  for (const x of records) {
    const line = item("p", x.size + " · " + x.mint.slice(0, 6) + "…" + x.mint.slice(-5)
      + " · " + x.time.slice(0, 10) + " ");
    line.append(button("Load to recheck", () => {
      if (el("check").disabled) return;
      el("mint").value = x.mint;
      el("quantity").value = x.size;
      el("lookup").dispatchEvent(new Event("input"));
      el("check").focus();
      put("progress","Review the mint and size, then choose Check token.");
    }));
    panel.append(line);
  }
  panel.append(button("Clear all saved checks on this browser", () => {
    try {
      localStorage.removeItem(historyKey);
      showChecks();
      el("compareHistory")?.remove();
    } catch { put("progress","Browser storage unavailable."); }
  }));
}
if (el("lookup")) {
  const panel = document.createElement("section");
  panel.id = "savedChecks";
  panel.className = "sizes";
  el("result").before(panel);
  showChecks();
}
function offerHistory(data) {
  el("compareHistory")?.remove();
  const section = document.createElement("section");
  section.id = "compareHistory";
  section.className = "sizes";
  el("result").prepend(section);
  const quote = data.exit;
  const same = x => x.mint === data.mint && x.size === data.size;
  const old = loadChecks().find(same);
  if (quote.status !== "quoted") {
    section.append(item("p", old ? "Recheck alert · No fresh full quote. Saved estimate retained. This does not establish a liquidity loss." :
      "No full quote. Check individual sizes below. Never add independent estimates together."));
    return;
  }
  const current = { mint: data.mint, size: data.size, amount: quote.estimated,
    symbol: quote.symbol, time: quote.observedAt };
  if (old && old.symbol === current.symbol && Date.parse(current.time) > Date.parse(old.time)) {
    const units = value => BigInt(value.split(".")[0]) * 1000000000n +
      BigInt((value.split(".")[1] || "").padEnd(9,"0"));
    const delta = units(current.amount) - units(old.amount);
    section.append(item("h2", delta < 0n ? "Recheck alert · Lower estimate" : "Since your saved check"),
      item("p", decimal(delta, 9) + " " + current.symbol + " vs. " + old.amount + " on " +
        old.time + ". Price and route changes can also affect proceeds."));
  }
  section.append(item("p","Keep up to five mint, amount and quote snapshots in this browser. Alerts run only when you check again."),
    button(old ? "Replace baseline" : "Save baseline", () => {
      if (Math.abs(Date.now() - Date.parse(current.time)) > 60000)
        return put("progress","Quote expired. Run another check first.");
      try {
        localStorage.setItem(historyKey, JSON.stringify([current, ...loadChecks().filter(x => !same(x))].slice(0, 5)));
        showChecks();
        put("progress", "Saved locally. Recheck later using the same size.");
      } catch { put("progress","Could not save in browser storage."); }
    }));
}

// A new report always starts with a public-mint-only card. No remote renderer.
function offerCard(data) {
  el("cardPreview")?.remove();
  const panel = document.createElement("details");
  panel.id = "cardPreview";
  const include = document.createElement("input");
  include.type = "checkbox";
  include.autocomplete = "off";
  const label = item("label", "");
  label.append(include, " Include my token amount and four exit estimates");
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 720;
  canvas.setAttribute("role", "img");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const draw = () => {
    const full = include.checked;
    const description = [];
    const write = (s,x,y,size,color="#ffffff",width=1060,weight=600) => {
      ctx.font = weight + " " + size + "px system-ui, sans-serif";
      ctx.fillStyle = color;
      ctx.fillText(s,x,y,width);
      description.push(s);
    };
    const mint = "#83f4db", light = "#c0d2ee";
    ctx.fillStyle = "#0c203e";
    ctx.fillRect(0,0,1200,720);
    write("TIDE TOOLS   /   SOLANA",60,71,26,mint);
    write("SLOT " + data.slot,805,71,24,light,330);
    write(full ? "Exit quotes by sale size" : "Who controls this mint?",60,161,65);
    write(data.mint,60,219,31,light);
    ctx.fillStyle = "#18385e";
    ctx.beginPath();
    ctx.roundRect(60,252,1080,276,22);
    ctx.fill();
    if (full) {
      write("Position: " + data.size + " tokens",92,304,29,mint,1000);
      data.ladder.forEach((r,i) => {
        const y = 358 + i * 46;
        const quoted = r.status === "quoted";
        write(r.pct + "%",92,y,26,light,120);
        write(quoted ? r.estimated + " " + r.symbol : "No quote",245,y,28,"#fff",455);
        if (quoted) write(r.provider + " · " + r.observedAt.slice(11,19) + " UTC",735,y,22,light,374);
      });
    } else {
      const rows = [["Mint authority",data.mintAuthority ? "Set" : "None"],
        ["Freeze authority",data.freezeAuthority ? "Set" : "None"],
        ["Token program",data.program]];
      rows.forEach(([key,value],i) => {
        write(key,98,325+i*81,34,light,540);
        write(value,695,325+i*81,36,"#fff",395);
      });
    }
    write(full ? "Independent estimates. Rates and routes can change. No sale was executed."
      : "These flags alone cannot establish token safety or account status.",60,588,26,light,1080,400);
    write("tidebuildlabs.github.io/tide-tools",60,662,30,mint,600);
    write(data.observedAt.slice(0,19).replace("T"," ")+" UTC",765,662,24,light,375);
    canvas.setAttribute("aria-label",description.join(". "));
  };
  const download = button("Download PNG", () => {
    draw();
    canvas.toBlob(blob => {
      if (!blob) return put("copyState", "Could not create image.");
      const href = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = href;
      link.download = "tide-solana-" + data.slot + ".png";
      link.click();
      setTimeout(() => URL.revokeObjectURL(href),60000);
    });
  });
  include.onchange = draw;
  panel.append(item("summary","Create a share card"),label,canvas,download,
    item("p","Preview before sharing. The PNG is generated on this device. The mint link never includes your size."));
  el("copyState").parentElement.after(panel);
  draw();
}

if(el("networkList")){
  const list=el("networkList"), form=el("contractForm"), input=el("contract");
  const choices={solana:[null,"Solana"],...networks};
  let current="solana", version=0;
  function resetContract(){
    version++;
    el("contractReport").hidden=true;
    put("contractStatus","");
    el("contractCheck").disabled=false;
  }
  function choose(key){
    if(!Object.hasOwn(choices,key)) return;
    resetContract();
    current=key;
    const isSol=key==="solana";
    el("solanaPanel").hidden=!isSol;
    el("contractPanel").hidden=isSol;
    for(const b of list.children)b.setAttribute("aria-pressed",String(b.dataset.key===key));
    el("aave").hidden=key!=="ethereum";
    put("networkHint","");
    if(!isSol){
      put("contractLabel",choices[key][1]+" contract address");
      put("example","Try "+choices[key][3]+" →");
      put("contractCheck","Check on "+choices[key][1]+" →");
    }
  }
  for(const [key,[,label]] of Object.entries(choices)){
    const b=button(label,()=>{
      choose(key);
      history.replaceState(null,"",location.pathname+(key==="solana"?"":"#chain="+key));
    });
    b.dataset.key=key;
    list.append(b);
  }
  function route(){
    const args=new URLSearchParams(location.hash.slice(1));
    const key=args.get("chain");
    choose(Object.hasOwn(networks,key)?key:"solana");
    if(current!=="solana")input.value=/^0x[0-9a-f]{40}$/i.test(args.get("address"))?args.get("address"):"";
  }
  route();
  window.addEventListener("hashchange",route);
  input.oninput=resetContract;
  el("mint").addEventListener("input",()=>{
    if(/^0x/i.test(el("mint").value.trim())){
      input.value=el("mint").value.trim();
      put("networkHint","0x address detected. Select its network above to continue.");
      list.firstElementChild.nextElementSibling.focus();
    }else put("networkHint","");
  });
  el("example").onclick=()=>{
    input.value=networks[current][2];
    form.requestSubmit();
  };
  el("aave").onclick=()=>{
    input.value="0x7fc66500c84a76ad7e9c93437bfc5ac33e2ddae9";
    form.requestSubmit();
  };
  form.onsubmit=async event=>{
    event.preventDefault();
    if(el("contractCheck").disabled) return;
    resetContract();
    const request=version, chain=current;
    el("contractCheck").disabled=true;
    put("contractStatus","Reading "+networks[chain][1]+" at a single block…");
    try{
      const data=await inspectToken(chain,input.value.trim());
      if(request!==version)return;
      el("contractFacts").replaceChildren(...Object.entries(data.facts).flatMap(([k,v])=>[item("dt",k),item("dd",v)]));
      el("contractFlags").replaceChildren(...(data.flags.length?data.flags:["No listed warning observed. Other controls may exist."]).map(x=>item("li",x)));
      put("contractTitle",data.name+" · Block "+data.block);
      put("contractSource",data.address+" · PublicNode · "+new Date(data.at).toISOString());
      shareReport(data,el("contractReport").firstElementChild);
      el("contractReport").hidden=false;
      put("contractStatus","Contract read complete. Results may be cached for 30 seconds.");
      count("report");
    }catch(error){
      if(request===version)put("contractStatus",error.message);
    }finally{
      if(request===version)el("contractCheck").disabled=false;
    }
  };
}

// Share observations separately from the URL. Opening the link never requests a check.
function shareReport(data, host) {
  host.querySelector(".snapshot")?.remove();
  const evm = Boolean(data.chain);
  const network = evm ? networks[data.chain][1] : "Solana";
  const address = evm ? data.address : data.mint;
  const point = evm ? "Block " + data.block : "Slot " + data.slot;
  const time = (evm ? new Date(data.at).toISOString() : data.observedAt).slice(0,19).replace("T"," ") + " UTC";
  const url = evm ? "https://tidebuildlabs.github.io/tide-tools/solana-token-checker.html#chain=" +
    data.chain + "&address=" + address : data.shareUrl;
  const state = value => value.startsWith("0x") ? "Set" : value;
  const facts = data.facts;
  const slots = evm ? ["implementation","admin","beacon"].map(k => state(facts["ERC-1967 " + k])) : [];
  const rows = evm ? [
    ["Owner",state(facts["Owner · owner()"])],
    ["Paused",facts["Paused · paused()"]],
    ["ERC-1967 slots",slots.includes("Set") ? "At least one set" : slots.includes("Unknown") ? "Unknown" : "All zero"]
  ] : [
    ["Mint authority",data.mintAuthority ? "Set" : "None"],
    ["Freeze authority",data.freezeAuthority ? "Set" : "None"],
    ["Token program",data.program]
  ];
  const title = "Tide Tools · " + network + " token controls";
  const note = "Limited checks only. Safety and sellability remain unverified.";
  const text = [title,address,point + " · " + time,...rows.map(r=>r.join(": ")),note].join("\n");
  const panel = item("section","");
  panel.className = "snapshot";
  const status = item("p","");
  status.setAttribute("role","status");
  const actions = item("div","");
  const copy = (label,value) => button(label,async()=>{
    try {
      await navigator.clipboard.writeText(value);
      status.textContent = "Copied.";
      count("copy");
    } catch { status.textContent = value; }
  });
  actions.append(copy("Copy report",text+"\n"+url));
  if(evm) actions.append(copy("Copy check link",url));
  if(navigator.share) actions.append(button("Share report",async()=>{
    try { await navigator.share({title,text,url}); }
    catch(e) { if(e.name!=="AbortError") status.textContent="Use Copy report instead."; }
  }));
  panel.append(item("h3","Share this risk report"),item("p","The report includes public controls and check time. The link loads the token for a fresh check. No position size or wallet details."),actions,status);
  if(evm) host.append(panel);
  else host.querySelector(".reportGrid").after(panel);
  const plans=item("a","Compare monitoring plans →");
  plans.href="pricing.html";
  if(!evm){
    const watch=item("a","Monitor this Solana mint →");
    watch.href="https://tide-solana-preview.onrender.com/points#watch="+data.mint;
    watch.referrerPolicy="no-referrer";
    panel.append(watch," · ",plans);
    return;
  }
  panel.append(plans);
  const canvas = document.createElement("canvas");
  canvas.width=1200;
  canvas.height=720;
  canvas.setAttribute("role","img");
  canvas.setAttribute("aria-label",text);
  const ctx = canvas.getContext("2d");
  if(!ctx) return;
  const ink="#0c203e", green="#83f4db", muted="#c0d2ee";
  function line(value,x,y,size,color="#fff",width=1080) {
    ctx.font="600 "+size+"px system-ui, sans-serif";
    ctx.fillStyle=color;
    ctx.fillText(value,x,y,width);
  }
  ctx.fillStyle=ink;
  ctx.fillRect(0,0,1200,720);
  line("TIDE TOOLS   /   "+network.toUpperCase(),60,70,28,green,680);
  line(point,780,70,25,muted,350);
  line("Token controls",60,158,66);
  line(address,60,216,33,muted);
  ctx.fillStyle="#18385e";
  ctx.fillRect(60,252,1080,276);
  rows.forEach(([key,value],i)=>{
    line(key,100,325+i*80,34,muted,480);
    line(value,646,325+i*80,34,value==="Unknown" ? "#ffcf80" : "#fff",455);
  });
  line(note,60,594,28);
  line("tidebuildlabs.github.io/tide-tools",60,663,28,green,635);
  line(time,730,663,25,muted,410);
  const preview = item("details","");
  preview.append(item("summary","Preview share card"),canvas);
  panel.append(preview);
  actions.append(button("Download PNG",()=>{
    const a=item("a","");
    a.download="tide-"+data.chain+"-"+data.block+".png";
    a.href=canvas.toDataURL("image/png");
    a.click();
  }));
}
