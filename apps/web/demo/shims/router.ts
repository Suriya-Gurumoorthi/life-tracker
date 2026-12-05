import * as React from "react";

/** Hash-based routing for the demo build: #/finance/transactions?review=1 */
function read() {
  const raw = location.hash.replace(/^#/, "") || "/today";
  const [path, qs = ""] = raw.split("?");
  return { path: path || "/today", qs };
}
let snap = read();
const subs = new Set<() => void>();
addEventListener("hashchange", () => {
  snap = read();
  subs.forEach((f) => f());
  scrollTo(0, 0);
});
const subscribe = (f: () => void) => (subs.add(f), () => subs.delete(f));
export const useLocation = () => React.useSyncExternalStore(subscribe, () => snap);
export function navigate(href: string, replace = false) {
  const h = `#${href}`;
  if (replace) history.replaceState(null, "", h);
  else history.pushState(null, "", h);
  snap = read();
  subs.forEach((f) => f());
  if (!replace) scrollTo(0, 0);
}
