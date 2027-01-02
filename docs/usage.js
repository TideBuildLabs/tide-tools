// No identifiers, mint addresses, quantities, page URLs or referrers.
const automated = navigator.webdriver === true;
const flag = "tide.tools.test";
function testMode() {
  const url = new URL(location.href);
  const mode = url.searchParams.get("tideTest");
  let enabled = mode === "1";
  try {
    if (mode === "1") localStorage.setItem(flag, "1");
    else if (mode === "0") localStorage.removeItem(flag);
    enabled = localStorage.getItem(flag) === "1";
  } catch { /* Storage can be disabled. */ }
  if (mode !== null) {
    url.searchParams.delete("tideTest");
    history.replaceState(history.state, "", url);
  }
  return enabled;
}
const manual = testMode();
if (manual) {
  const notice = document.createElement("aside");
  notice.setAttribute("role", "status");
  notice.append("Test mode · Excluded from regular counts. ");
  const exit = document.createElement("button");
  exit.type = "button";
  exit.textContent = "Exit test mode";
  exit.onclick = () => {
    try { localStorage.removeItem(flag); } catch {}
    notice.textContent = "Test mode ends on your next page load.";
  };
  notice.append(exit);
  document.body.prepend(notice);
}
function testing() {
  if (automated || manual) return true;
  try { return localStorage.getItem(flag) === "1"; } catch { return false; }
}
const regularEndpoint = "https://tide-tools-events.onrender.com/count/";
const testEndpoint = "https://tide-solana-preview.onrender.com/test-count/";
// Defer only events known to be unsent, in memory on this page.
const offline = [];
globalThis.addEventListener?.("online", () => {
  for (const { event, at } of offline.splice(0))
    if (Date.now() - at < 60000) count(event);
});
export function count(event) {
  if (
    location.origin !== "https://tidebuildlabs.github.io" ||
    navigator.globalPrivacyControl ||
    navigator.doNotTrack === "1" ||
    !["view", "report", "copy"].includes(event)
  )
    return;
  if (navigator.onLine === false) {
    if (offline.length < 12) offline.push({ event, at: Date.now() });
    return;
  }
  void fetch((testing() ? testEndpoint : regularEndpoint) + event, {
    method: "POST",
    credentials: "omit",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    redirect: "error",
    keepalive: true,
  }).catch(() => {});
}
let viewed = false;
function visible() {
  if (viewed || document.visibilityState !== "visible") return;
  viewed = true;
  count("view");
}
document.addEventListener("visibilitychange", visible);
globalThis.addEventListener?.("pageshow", (event) => {
  if (event.persisted) viewed = false;
  visible();
});
visible();
