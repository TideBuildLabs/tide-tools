// No identifiers, mint addresses, quantities, page URLs or referrers.
const endpoint = "https://tide-tools-events.onrender.com";
// Defer only events known to be unsent, in memory on this page.
const offline = [];
globalThis.addEventListener?.("online", () => {
  for (const { event, at } of offline.splice(0))
    if (Date.now() - at < 60000) count(event);
});
export function count(event) {
  if (
    !endpoint ||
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
  void fetch(endpoint + "/count/" + event, {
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
