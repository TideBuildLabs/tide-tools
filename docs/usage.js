// No identifiers, mint addresses, quantities, page URLs or referrers.
const endpoint = "https://tide-tools-events.onrender.com";
export function count(event) {
  if (
    !endpoint ||
    location.origin !== "https://tidebuildlabs.github.io" ||
    navigator.globalPrivacyControl ||
    navigator.doNotTrack === "1" ||
    !["view", "report", "copy"].includes(event)
  )
    return;
  void fetch(endpoint + "/count/" + event, {
    method: "POST",
    credentials: "omit",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    redirect: "error",
    keepalive: true,
  }).catch(() => {});
}
if (document.visibilityState === "visible") count("view");
else
  document.addEventListener("visibilitychange", function visible() {
    if (document.visibilityState !== "visible") return;
    document.removeEventListener("visibilitychange", visible);
    count("view");
  });
