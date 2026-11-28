// Helikia's browser app: one build, four routes.
//   /        the landing page (live numbers from the contract, how it works)
//   /shop    the demo merchant (no wallet: reads public state)
//   /wallet  the holder (connects a Midnight wallet, proves provePass)
//   /verify  the public checker (no wallet: reads public state)
// The shop and the checker are paper (cream) pages; the wallet stays on the
// dark ground, like the landing page. Ejected from the new:ui template; the
// wallet and provider plumbing below is still the template's.
import { useEffect, useState } from "react";
import { Mark } from "@/components/landing/hero";
import { WalletProvider } from "@/providers/wallet-context";
import { MidnightProvidersProvider } from "@/providers/midnight-providers";
import { NETS, NET_LABEL, type Net, initialContract, initialNet, rememberNet, shortHex } from "@/lib/helikia-public";
import { type Route, navigate, useRoute } from "@/lib/router";
import { HomePage } from "@/pages/home";
import { ShopPage } from "@/pages/shop";
import { WalletPage } from "@/pages/wallet";
import { VerifyPage } from "@/pages/verify";

const TABS: { route: Route; label: string }[] = [
  { route: "shop", label: "shop" },
  { route: "wallet", label: "wallet" },
  { route: "verify", label: "checker" },
];

const TITLES: Record<Route, string> = {
  home: "Helikia: prove you’re 18+ without showing your ID",
  shop: "Shop · Helikia",
  wallet: "Wallet · Helikia",
  verify: "Check a pass · Helikia",
};

function go(e: React.MouseEvent, to: string) {
  e.preventDefault();
  navigate(to);
}

export function App() {
  const route = useRoute();
  useEffect(() => {
    document.title = TITLES[route];
  }, [route]);
  const [net, setNet] = useState<Net>(initialNet);
  const contract = initialContract(net);

  if (route === "home") {
    return (
      <WalletProvider>
        <MidnightProvidersProvider>
          <main>
            <HomePage net={net} contract={contract} />
          </main>
        </MidnightProvidersProvider>
      </WalletProvider>
    );
  }

  const paper = route === "shop" || route === "verify";
  const width = route === "shop" ? "max-w-5xl" : "max-w-3xl";

  return (
    <WalletProvider>
      <MidnightProvidersProvider>
        <div className={`flex min-h-screen flex-col ${paper ? "paper" : "bg-background text-foreground"}`}>
          <header className="border-b border-border">
            <div className={`mx-auto flex ${width} flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4`}>
              <a
                href="/"
                aria-label="helikia home"
                className="flex items-center gap-2.5 text-lg font-medium tracking-[-0.02em]"
                onClick={(e) => go(e, "/")}
              >
                <Mark />
                <span aria-hidden>helikia</span>
              </a>
              <nav aria-label="Pages" className="flex items-center gap-7 text-sm">
                {TABS.map((t) => (
                  <a
                    key={t.route}
                    href={`/${t.route}`}
                    aria-current={route === t.route ? "page" : undefined}
                    onClick={(e) => go(e, `/${t.route}`)}
                    className={`nav-link ${route === t.route ? "font-medium after:!scale-x-100" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    {t.label}
                  </a>
                ))}
              </nav>
            </div>
          </header>

          <main className={`mx-auto flex w-full ${width} flex-1 flex-col gap-12 px-5 py-10 sm:py-14`}>
            {route === "shop" && <ShopPage key={`${net}:${contract}`} net={net} contract={contract} />}
            {route === "wallet" && <WalletPage net={net} />}
            {route === "verify" && <VerifyPage net={net} contract={contract} />}
            <PrivacyTable />
          </main>

          <footer className="border-t border-border">
            <div className={`mx-auto flex ${width} flex-wrap items-center justify-between gap-4 px-5 py-5 text-muted-foreground`}>
              <p className="hud">test credentials only · built on midnight</p>
              <div className="hud flex flex-wrap items-center gap-x-5 gap-y-2">
                {contract && <span>contract {shortHex(contract)}</span>}
                {route !== "wallet" && (
                  <label className="flex items-center gap-2">
                    network
                    <select
                      className="rounded-full border border-border bg-transparent px-3 py-1 font-mono text-[11px] uppercase tracking-[0.1em] text-foreground"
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
            </div>
          </footer>
        </div>
      </MidnightProvidersProvider>
    </WalletProvider>
  );
}

function PrivacyTable() {
  const col = (title: string, items: string[], strong: boolean) => (
    <div>
      <h2 className={`hud ${strong ? "text-foreground" : "text-muted-foreground"}`}>{title}</h2>
      <ul className="mt-3 divide-y divide-border border-y border-border text-sm">
        {items.map((i) => (
          <li key={i} className="py-2.5">
            {i}
          </li>
        ))}
      </ul>
    </div>
  );
  return (
    <section className="mt-4 grid gap-8 sm:grid-cols-2" aria-label="What a pass shares">
      {col(
        "What the shop saw",
        [
          "That a trusted issuer says you're 18 or over",
          "Its own site id and checkout session",
          "The hour of the check",
          "A one-time code that stops reuse within the hour",
        ],
        false,
      )}
      {col(
        "What stayed on your device",
        [
          "Your name and birth date",
          "Your document and its signature",
          "Which issuer signed it",
          "Anything linking this check to your other checks",
        ],
        true,
      )}
    </section>
  );
}
