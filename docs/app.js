import { units, ladder } from "./model.js";
const el = (id) => document.getElementById(id);
const inputs = ["base", "quote", "size"].map(el);
const format = (x) =>
  Number(x).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const amount = (x) =>
  Number(x) >= 1e9 || Number(x) < 0.01 ? Number(x).toExponential(3) : format(x);
let selection = 3,
  rows = [];
function plot(base, size) {
  const x = (f) => 18 + 584 * f,
    y = (n) => 178 - 157 * n;
  const fraction = (f) => (f * 0.9975) / (1 + ((f * size) / base) * 0.9975);
  const points = Array.from({ length: 101 }, (_, i) =>
    [x(i / 100), y(fraction(i / 100))].join(","),
  ).join(" ");
  const f = rows[selection].pct / 100;
  el("plot").innerHTML =
    `<defs><linearGradient id="water" x2="0" y2="1"><stop stop-color="#86f6df" stop-opacity=".36"/><stop offset="1" stop-color="#86f6df" stop-opacity=".02"/></linearGradient></defs>
 ${[0, 0.25, 0.5, 0.75, 1].map((n) => `<path d="M18 ${y(n)}H602M${x(n)} 21V178" stroke="#ffffff" stroke-opacity=".14"/>`).join("")}
 <polygon fill="url(#water)" points="${points} 602,178 18,178"/>
 <path d="M18 178L602 21" stroke="#ddeaff" stroke-width="2.2" stroke-dasharray="7 7"/>
 <polyline points="${points}" fill="none" stroke="#86f6df" stroke-width="4" stroke-linecap="round"/>
 <path d="M${x(f)} 178V${y(fraction(f))}" stroke="#86f6df" stroke-dasharray="4 5"/>
 ${rows.map((r, i) => `<circle cx="${x(r.pct / 100)}" cy="${y(fraction(r.pct / 100))}" r="${i === selection ? 8 : 4}" fill="#86f6df" stroke="${i === selection ? "white" : "#102d79"}" stroke-width="2"/><text x="${x(r.pct / 100)}" y="203" fill="#daeaff" font-size="19" text-anchor="middle">${r.pct}%</text>`).join("")}`;
}
function update() {
  el("status").textContent = "";
  try {
    const [base, quote, size] = inputs.map((i) => units(i.value.trim()));
    rows = ladder(base, quote, size).rows;
    if (rows.some((r) => r.unknown)) throw Error();
    el("error").textContent = "";
    el("copy").disabled = false;
    el("rows").innerHTML = rows
      .map(
        (r, i) =>
          `<tr class="${i === selection ? "on" : ""}" data-index="${i}"><td><button type="button" aria-pressed="${i === selection}">${r.pct}%</button></td><td>${amount(r.sold)}</td><td>${amount(r.received)}</td><td>${(r.lossBps / 100).toFixed(2)}%</td></tr>`,
      )
      .join("");
    const selected = rows[selection];
    el("amount").textContent = amount(selected.received);
    el("gap").textContent =
      selected.pct +
      "% sold · " +
      (selected.lossBps / 100).toFixed(2) +
      "% below spot value";
    plot(Number(base), Number(size));
  } catch {
    rows = [];
    el("copy").disabled = true;
    el("amount").textContent = "—";
    for (const id of ["gap", "plot", "rows"]) el(id).replaceChildren();
    el("error").textContent =
      "Enter positive amounts with up to nine decimals. All four sales must be large enough to measure.";
  }
}
inputs.forEach((i) => i.addEventListener("input", update));
el("rows").onclick = (e) => {
  const tr = e.target.closest("tr");
  if (!tr) return;
  selection = Number(tr.dataset.index);
  update();
  el("rows")
    .rows[selection].querySelector("button")
    .focus({ preventScroll: true });
};
el("reset").onclick = () => {
  inputs.forEach((i) => (i.value = i.defaultValue));
  selection = 3;
  update();
};
el("copy").onclick = async () => {
  const report = [
    "Tide Tools · hypothetical pool · 0.25% fee",
    ...rows.map(
      (r) =>
        r.pct +
        "% · sold " +
        r.sold +
        " · received " +
        r.received +
        " · " +
        r.lossBps +
        " bps below spot",
    ),
    "https://tidebuildlabs.github.io/tide-tools/",
  ].join("\n");
  try {
    await navigator.clipboard.writeText(report);
    el("status").textContent = "Copied all four scenarios.";
  } catch {
    el("status").textContent = report;
  }
};
update();
