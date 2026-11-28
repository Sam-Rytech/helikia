// A small path router on the History API: / (landing), /shop, /wallet, /verify.
// Vite's dev server and `vite preview` fall back to index.html for any path;
// a static host needs the same rewrite (README; ui/vercel/vercel.json).
import { useEffect, useState } from "react";

export type Route = "home" | "shop" | "wallet" | "verify";
export const APP_ROUTES: Exclude<Route, "home">[] = ["shop", "wallet", "verify"];

const routeOf = (pathname: string): Route => {
  const seg = pathname.replace(/\/+$/, "").split("/").pop() ?? "";
  return (APP_ROUTES as string[]).includes(seg) ? (seg as Route) : "home";
};

export function navigate(to: string) {
  window.history.pushState(null, "", to);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo(0, 0);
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
