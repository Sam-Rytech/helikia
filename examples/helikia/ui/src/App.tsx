// Helikia's browser app: one build, four routes.
//   /        the landing page (live numbers from the contract, how it works)
//   /shop    the demo merchant (no wallet: reads public state)
//   /wallet  the holder (connects a Midnight wallet, proves provePass)
//   /verify  the public checker (no wallet: reads public state)
// Ejected from the new:ui template (it gates everything behind a wallet);
// the wallet and provider plumbing below is still the template's.
import { useEffect, useState } from "react";
import { WalletProvider } from "@/providers/wallet-context";
import { MidnightProvidersProvider } from "@/providers/midnight-providers";
import { NETS, NET_LABEL, type Net, initialContract, initialNet, rememberNet } from "@/lib/helikia-public";
import { type Route, navigate, useRoute } from "@/lib/router";
import { HomePage } from "@/pages/home";
import { ShopPage } from "@/pages/shop";
import { WalletPage } from "@/pages/wallet";
import { VerifyPage } from "@/pages/verify";

const TABS: { route: Route; label: string }[] = [
  { route: "shop", label: "Shop" },
  { route: "wallet", label: "Wallet" },
  { route: "verify", label: "Checker" },
];

const TITLES: Record<Route, string> = {
  home: "Helikia: prove you’re 18+ without showing your ID",
  shop: "Shop · Helikia",
  wallet: "Wallet · Helikia",
  verify: "Check a pass · Helikia",
};

export function App() {
  const route = useRoute();
  useEffect(() => {
    document.title = TITLES[route];
  }, [route]);
  const [net, setNet] = useState<Net>(initialNet);
  const contract = initialContract(net);

  return (
    <WalletProvider>
      <MidnightProvidersProvider>
        <div className="min-h-screen bg-background text-foreground">
          <header className="border-b border-border">
            <div className={`mx-auto flex ${route === "home" ? "max-w-6xl sm:px-6" : "max-w-3xl"} flex-wrap items-end justify-between gap-x-6 gap-y-3 px-4 pt-5`}>
              <a
                href="/"
                className="pb-3"
                aria-current={route === "home" ? "page" : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  navigate("/");
                }}
              >
                <p className="text-xl font-extrabold tracking-tight">Helikia</p>
                <p className="text-sm text-muted-foreground">Prove you're 18 or over without showing your ID</p>
              </a>
              <nav aria-label="Pages" className="flex gap-1">
                {TABS.map((t) => (
                  <a
                    key={t.route}
                    href={`/${t.route}`}
                    aria-current={route === t.route ? "page" : undefined}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(`/${t.route}`);
                    }}
                    className={
                      route === t.route
                        ? "border-b-2 border-foreground px-3 pb-3 text-sm font-semibold"
                        : "border-b-2 border-transparent px-3 pb-3 text-sm text-muted-foreground hover:text-foreground"
                    }
                  >
                    {t.label}
                  </a>
                ))}
              </nav>
            </div>
          </header>

          {route === "home" ? (
            <main>
              <HomePage net={net} contract={contract} />
            </main>
          ) : (
            <main className="mx-auto flex max-w-3xl flex-col gap-10 px-4 py-8">
              {route === "shop" && <ShopPage key={`${net}:${contract}`} net={net} contract={contract} />}
              {route === "wallet" && <WalletPage net={net} />}
              {route === "verify" && <VerifyPage net={net} contract={contract} />}
              <PrivacyTable />
            </main>
          )}

          <footer className="border-t border-border">
            <div className={`mx-auto flex ${route === "home" ? "max-w-6xl sm:px-6" : "max-w-3xl"} flex-wrap items-center justify-between gap-3 px-4 py-4 text-sm text-muted-foreground`}>
              <p>Test credentials only. Built on Midnight.</p>
              {route !== "wallet" && (
                <label className="flex items-center gap-2">
                  Network
                  <select
                    className="rounded-sm border border-border bg-card px-2 py-1 text-foreground"
                    value={net}
                    onChange={(e) => {
                      const next = e.target.value as Net;
                      rememberNet(next);
                      setNet(next);
                    }}
                  >
                    {NETS.map((n) => (
                      <option key={n} value={n}>
                        {NET_LABEL[n]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          </footer>
        </div>
      </MidnightProvidersProvider>
    </WalletProvider>
  );
}

function PrivacyTable() {
  return (
    <section className="grid gap-6 border-t border-border pt-8 sm:grid-cols-2">
      <div>
        <h2 className="font-semibold">What the shop saw</h2>
        <ul className="mt-2 flex flex-col gap-1 text-sm text-muted-foreground">
          <li>That a trusted issuer says you're 18 or over</li>
          <li>Its own site id and checkout session</li>
          <li>The hour of the check</li>
          <li>A one-time code that stops reuse within the hour</li>
        </ul>
      </div>
      <div>
        <h2 className="font-semibold">What stayed on your device</h2>
        <ul className="mt-2 flex flex-col gap-1 text-sm text-muted-foreground">
          <li>Your name and birth date</li>
          <li>Your document and its signature</li>
          <li>Which issuer signed it</li>
          <li>Anything linking this check to your other checks</li>
        </ul>
      </div>
    </section>
  );
}
