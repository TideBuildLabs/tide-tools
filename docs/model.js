const check = (condition, msg = "Invalid input") => {
  if (!condition) throw Error(msg);
};
const amount = {
  type: "string",
  pattern: "^[0-9]{1,18}([.][0-9]{1,9})?$",
  description: "Positive decimal, up to nine fractional digits",
};
const scale = 1000000000n;
function units(x) {
  check(typeof x === "string" && new RegExp(amount.pattern).test(x));
  const [a, b = ""] = x.split(".");
  const n = BigInt(a) * scale + BigInt(b.padEnd(9, "0"));
  check(n > 0n);
  return n;
}
function dec(n) {
  return String(n / scale) + "." + String(n % scale).padStart(9, "0");
}
function ladder(x, y, n) {
  return {
    model:
      "constant product, 25 bps pool fee, no routing, transfer fees or gas",
    rows: [10, 25, 50, 100].map((pct) => {
      const sold = (n * BigInt(pct)) / 100n;
      const paid = (sold * 9975n) / 10000n;
      const out = (paid * y) / (x + paid);
      if (!out) return { pct, unknown: true };
      return {
        pct,
        sold: dec(sold),
        received: dec(out),
        lossBps: Number(((sold * y - out * x) * 10000n) / (sold * y)),
      };
    }),
  };
}

export { check, amount, scale, units, dec, ladder };
