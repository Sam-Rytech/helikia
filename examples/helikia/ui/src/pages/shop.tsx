// /shop: the merchant. A demo wine shop whose checkout stays locked until a
// Helikia pass for this browser's session id lands on chain. No wallet: it
// only polls the contract's public `sessions` map through the indexer.
// The shop is a paper page; the Helikia age check sits in it as a dark module.
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Mark } from "@/components/landing/hero";
import { Seal } from "@/components/seal";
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
  { name: "Douro tinto", detail: "Red, Portugal, 2021", price: "€14.00", tone: "var(--umber)" },
  { name: "Albariño", detail: "White, Rías Baixas, 2023", price: "€17.50", tone: "var(--gold)" },
  { name: "Vinho verde rosé", detail: "Rosé, Minho, 2024", price: "€11.00", tone: "var(--ochre)" },
];

/** A plain bottle, drawn in the wine's tone. */
function Bottle({ tone }: { tone: string }) {
  return (
    <svg viewBox="0 0 80 200" className="h-40 w-auto" aria-hidden>
      <path d="M33 6h14v40c0 8 18 18 18 40v100c0 6-4 10-10 10H25c-6 0-10-4-10-10V86c0-22 18-32 18-40z" fill={tone} />
      <rect x="31" y="2" width="18" height="12" rx="2" fill="var(--umber)" />
      <rect x="15" y="110" width="50" height="46" fill="var(--cream)" opacity="0.92" />
      <path d="M24 124h32M24 132h22" stroke="var(--ochre)" strokeWidth="2" />
    </svg>
  );
}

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
  const verifyUrl = `/verify?${new URLSearchParams({ session, net, contract }).toString()}`;

  return (
    <div className="flex flex-col gap-12">
      <section className="flex flex-col gap-4">
        <p className="hud text-muted-foreground">{DEMO_SITE_LABEL}</p>
        <h1 className="max-w-3xl text-[clamp(36px,6vw,72px)] font-medium leading-[0.98] tracking-[-0.035em]">
          Wines from the Atlantic <em className="serif text-ochre">coast.</em>
        </h1>
        <p className="max-w-xl text-muted-foreground">
          A demo shop. Selling wine means checking that you're 18 or over, but this shop never sees your ID.
        </p>
      </section>

      <ul className="grid gap-4 sm:grid-cols-3">
        {WINES.map((w) => (
          <li key={w.name} className="flex flex-col rounded-[22px] border border-border p-5">
            <div className="flex h-48 items-end justify-center rounded-[14px] bg-secondary pb-3">
              <Bottle tone={w.tone} />
            </div>
            <div className="mt-4 flex items-baseline justify-between gap-3">
              <p className="font-medium">{w.name}</p>
              <p className="font-mono text-sm tabular-nums">{w.price}</p>
            </div>
            <p className="text-sm text-muted-foreground">{w.detail}</p>
          </li>
        ))}
      </ul>

      {/* The Helikia module: a dark island in the shop's paper page. */}
      <section aria-live="polite" className="night overflow-hidden rounded-[28px] border border-bronze">
        <div className="flex items-center justify-between gap-4 border-b border-bronze px-6 py-3.5 sm:px-8">
          <p className="flex items-center gap-2 text-sm font-medium">
            <Mark className="h-5 w-5" />
            Helikia age check
          </p>
          <p className="hud text-muted-foreground">
            {gate === "verified" ? "passed" : gate === "waiting" ? "waiting for proof" : "locked"}
          </p>
        </div>
        <div className="grid gap-6 p-6 sm:grid-cols-[1fr_auto] sm:items-center sm:p-8">
          {gate !== "verified" ? (
            <>
              <div>
                <h2 className="text-2xl font-medium tracking-[-0.02em]">Checkout is locked</h2>
                <p className="mt-2 max-w-prose text-sm text-muted-foreground">
                  Prove you're 18 or over with Helikia. Your wallet checks your mobile ID and sends a proof; this shop
                  gets a yes, and nothing else.
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
                  <Button
                    size="lg"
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
                      className="nav-link text-sm"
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
                  <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
                    <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-bright" aria-hidden />
                    Waiting for your proof. Proving takes about a minute; this page checks every 4 seconds.
                  </p>
                )}
              </div>
              <div
                className="hidden h-32 w-32 items-center justify-center rounded-full border border-dashed border-bronze sm:flex"
                aria-hidden
              >
                <span className="hud text-muted-foreground">18+ ?</span>
              </div>
            </>
          ) : (
            <>
              <div className="unlock-reveal">
                <h2 className="text-2xl font-medium tracking-[-0.02em]">
                  Age <em className="serif text-bright">verified.</em>
                </h2>
                <p className="mt-2 max-w-prose text-sm text-muted-foreground">
                  We learned that you're 18 or over. We didn't learn your name, birth date or document.
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
                  <Button size="lg" disabled={ordered} onClick={() => setOrdered(true)}>
                    {ordered ? "Order placed (demo)" : "Place order"}
                  </Button>
                  <a
                    className="nav-link text-sm"
                    href={verifyUrl}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(verifyUrl);
                    }}
                  >
                    Check this pass yourself
                  </a>
                  <button
                    type="button"
                    className="nav-link text-sm text-muted-foreground"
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
              <Seal className="stamp-in h-32 w-32" />
            </>
          )}
        </div>
        {(!contract || problem) && (
          <div className="px-6 pb-5 text-sm text-destructive sm:px-8">
            {!contract && (
              <p>No contract address for this network. Deploy one (npm run deploy) or add ?contract= to the URL.</p>
            )}
            {problem && <p>{problem}</p>}
          </div>
        )}
        <p className="break-all border-t border-bronze px-6 py-3 font-mono text-[11px] text-muted-foreground sm:px-8">
          session {session}
        </p>
      </section>
    </div>
  );
}
