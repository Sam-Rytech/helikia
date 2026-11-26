// /shop: the merchant. A demo wine shop whose checkout stays locked until a
// Helikia pass for this browser's session id lands on chain. No wallet: it
// only polls the contract's public `sessions` map through the indexer.
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DEMO_SITE_LABEL,
  DEMO_SITE_NAME,
  type Net,
  readPublicLedger,
  randomSession,
  fromHex,
  siteIdOf,
  toHex,
} from "@/lib/helikia-public";
import { navigate } from "@/lib/router";

const WINES = [
  { name: "Douro tinto", detail: "Red, Portugal, 2021", price: "€14.00" },
  { name: "Albariño", detail: "White, Rías Baixas, 2023", price: "€17.50" },
  { name: "Vinho verde rosé", detail: "Rosé, Minho, 2024", price: "€11.00" },
];

type Gate = "locked" | "waiting" | "verified";

export function ShopPage({ net, contract }: { net: Net; contract: string }) {
  // One checkout session per browser tab, kept until the customer starts a new
  // checkout, so coming back from the wallet in the same tab resumes it. The
  // merchant hands it only to its own customer.
  const [session, setSession] = useState<string>(() => {
    const key = `helikia:shop-session:${net}:${contract}`;
    try {
      const saved = window.sessionStorage.getItem(key);
      if (saved && /^[0-9a-f]{64}$/.test(saved)) return saved;
      const fresh = toHex(randomSession());
      window.sessionStorage.setItem(key, fresh);
      return fresh;
    } catch {
      return toHex(randomSession());
    }
  });
  const [siteId, setSiteId] = useState<string | null>(null);
  const [gate, setGate] = useState<Gate>("locked");
  const [problem, setProblem] = useState<string | null>(null);
  const [ordered, setOrdered] = useState(false);

  useEffect(() => {
    void siteIdOf(DEMO_SITE_NAME).then((b) => setSiteId(toHex(b)));
  }, []);

  // Poll every 4 s until the pass lands (the first read also checks the setup).
  useEffect(() => {
    if (!contract || gate === "verified") return;
    let stop = false;
    const tick = async () => {
      try {
        const l = await readPublicLedger(net, contract);
        if (stop) return;
        const sid = siteId ? fromHex(siteId) : null;
        if (sid && !l.sites.member(sid)) {
          setProblem("This shop isn't registered with the Helikia contract yet (npm run admin -- register-site).");
          return;
        }
        setProblem(null);
        const s = fromHex(session);
        if (l.sessions.member(s) && toHex(l.sessions.lookup(s)) === siteId) setGate("verified");
      } catch (e) {
        if (!stop) setProblem(e instanceof Error ? e.message : String(e));
      }
    };
    void tick();
    const id = window.setInterval(() => void tick(), 4000);
    return () => {
      stop = true;
      window.clearInterval(id);
    };
  }, [net, contract, siteId, session, gate]);

  const walletUrl = siteId
    ? `/wallet?${new URLSearchParams({ site: siteId, session, net, contract }).toString()}`
    : null;

  return (
    <div className="flex flex-col gap-8">
      <section className="rounded-md border border-wine/25 bg-wine-soft px-5 py-6">
        <p className="text-sm font-semibold text-wine">{DEMO_SITE_LABEL}</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-wine">Wines from the Atlantic coast</h2>
        <p className="mt-2 max-w-prose text-sm text-wine/80">
          A demo shop. Selling wine means checking that you're 18 or over, but this shop never sees
          your ID.
        </p>
      </section>

      <ul className="divide-y divide-border border-y border-border">
        {WINES.map((w) => (
          <li key={w.name} className="flex items-baseline justify-between gap-4 py-3">
            <div>
              <p className="font-semibold">{w.name}</p>
              <p className="text-sm text-muted-foreground">{w.detail}</p>
            </div>
            <p className="tabular-nums">{w.price}</p>
          </li>
        ))}
      </ul>

      <section aria-live="polite" className="rounded-md border border-border bg-card p-5">
        {gate !== "verified" ? (
          <>
            <h3 className="text-lg font-semibold">Checkout is locked</h3>
            <p className="mt-1 max-w-prose text-sm text-muted-foreground">
              Prove you're 18 or over with Helikia. Your wallet checks your mobile ID and sends a proof;
              this shop gets a yes, and nothing else.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button
                disabled={!walletUrl || !contract}
                onClick={() => {
                  if (!walletUrl) return;
                  setGate("waiting");
                  window.open(walletUrl, "_blank", "noopener");
                }}
              >
                Verify age with Helikia
              </Button>
              {walletUrl && (
                <button
                  type="button"
                  className="text-sm underline underline-offset-4"
                  onClick={() => {
                    setGate("waiting");
                    navigate(walletUrl);
                  }}
                >
                  Open the wallet in this tab instead
                </button>
              )}
            </div>
            {gate === "waiting" && (
              <p className="mt-4 text-sm text-muted-foreground">
                Waiting for your proof. Proving takes about a minute; this page checks every 4 seconds.
              </p>
            )}
          </>
        ) : (
          <div className="unlock-reveal">
            <h3 className="text-lg font-semibold text-pass">Age verified</h3>
            <p className="mt-1 max-w-prose text-sm">
              We learned that you're 18 or over. We didn't learn your name, birth date or document.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button className="bg-pass hover:bg-pass/90" disabled={ordered} onClick={() => setOrdered(true)}>
                {ordered ? "Order placed (demo)" : "Place order"}
              </Button>
              <a
                className="text-sm underline underline-offset-4"
                href={`/verify?${new URLSearchParams({ session, net, contract }).toString()}`}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(`/verify?${new URLSearchParams({ session, net, contract }).toString()}`);
                }}
              >
                Check this pass yourself
              </a>
              <button
                type="button"
                className="text-sm text-muted-foreground underline underline-offset-4"
                onClick={() => {
                  const fresh = toHex(randomSession());
                  try {
                    window.sessionStorage.setItem(`helikia:shop-session:${net}:${contract}`, fresh);
                  } catch {
                    // per-tab convenience only
                  }
                  setSession(fresh);
                  setOrdered(false);
                  setGate("locked");
                }}
              >
                Start a new checkout
              </button>
            </div>
          </div>
        )}
        {!contract && (
          <p className="mt-4 text-sm text-destructive">
            No contract address for this network. Deploy one (npm run deploy) or add ?contract= to the URL.
          </p>
        )}
        {problem && <p className="mt-4 text-sm text-destructive">{problem}</p>}
        <p className="mt-4 break-all font-mono text-xs text-muted-foreground">session {session}</p>
      </section>
    </div>
  );
}
