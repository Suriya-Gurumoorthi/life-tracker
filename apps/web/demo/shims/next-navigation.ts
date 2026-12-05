import * as React from "react";
import { navigate, useLocation } from "./router";

export function useRouter() {
  return React.useMemo(() => ({ push: (h: string) => navigate(h), replace: (h: string) => navigate(h, true), refresh: () => {}, back: () => history.back(), prefetch: () => {} }), []);
}
export const usePathname = () => useLocation().path;
export function useSearchParams() {
  const { qs } = useLocation();
  return React.useMemo(() => new URLSearchParams(qs), [qs]);
}
export function redirect(h: string): never {
  navigate(h, true);
  throw new Error("redirect");
}
export function notFound(): never {
  throw new Error("not found");
}
