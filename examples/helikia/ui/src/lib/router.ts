// A three-route path router (/shop, /wallet, /verify) on the History API.
// Vite's dev server and `vite preview` fall back to index.html for any path;
// a static host needs the same rewrite (README).
import { useEffect, useState } from "react";

export type Route = "shop" | "wallet" | "verify";
export const ROUTES: Route[] = ["shop", "wallet", "verify"];

const routeOf = (pathname: string): Route => {
  const seg = pathname.replace(/\/+$/, "").split("/").pop() ?? "";
  return (ROUTES as string[]).includes(seg) ? (seg as Route) : "shop";
};

export function navigate(to: string) {
  window.history.pushState(null, "", to);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => routeOf(window.location.pathname));
  useEffect(() => {
    const on = () => setRoute(routeOf(window.location.pathname));
    window.addEventListener("popstate", on);
    return () => window.removeEventListener("popstate", on);
  }, []);
  return route;
}
