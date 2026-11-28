// "/": Helikia's front door. The hero is the credential card itself: scrolling
// hides its fields one by one until only "Over 18: Yes" is left, which is all
// a shop learns. Below: live numbers read from Preprod, how a pass works with
// the real screens, and today's ID upload next to Helikia.
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { HeroCard } from "@/components/hero-card";
import { type Net, NET_LABEL, indexerFor, readPublicLedger, shortHex } from "@/lib/helikia-public";
import { navigate } from "@/lib/router";

const FIELD_COUNT = 4;

const prefersReducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** True while the media query matches. */
function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => window.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const change = () => setOn(mq.matches);
    mq.addEventListener("change", change);
    return () => mq.removeEventListener("change", change);
  }, [query]);
  return on;
}

/**
 * Narrow screens: the hero is taller than the screen, so it can't stay pinned.
 * Instead the card hides its fields one by one by itself once it is in view.
 */
function useAutoRedact(ref: React.RefObject<HTMLElement | null>, enabled: boolean, total: number): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    if (prefersReducedMotion()) {
      setN(total);
      return;
    }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    let timer = 0;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting || timer) return;
        timer = window.setInterval(() => {
          setN((k) => {
            if (k + 1 >= total) window.clearInterval(timer);
            return Math.min(total, k + 1);
          });
        }, 650);
        io.disconnect();
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      if (timer) window.clearInterval(timer);
    };
  }, [ref, enabled, total]);
  return n;
}

/** 0..1: how far the visitor has scrolled through the hero's sticky track. */
function useTrackProgress(ref: React.RefObject<HTMLElement | null>, enabled: boolean): number {
  const [p, setP] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    if (prefersReducedMotion()) {
      setP(1);
      return;
    }
    let frame = 0;
    const update = () => {
      frame = 0;
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const span = Math.max(1, r.height - window.innerHeight);
      setP(Math.min(1, Math.max(0, -r.top / span)));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [ref, enabled]);
  return p;
}

function Link({ to, children, className }: { to: string; children: React.ReactNode; className?: string }) {
  return (
    <a
      href={to}
      className={className}
      onClick={(e) => {
        e.preventDefault();
        navigate(to);
      }}
    >
      {children}
    </a>
  );
}

type Stats = { passes: bigint; issuers: bigint; sites: bigint; block: number | null };

function LiveStrip({ net, contract }: { net: Net; contract: string }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!contract) return;
    let stop = false;
    (async () => {
      try {
        const [l, block] = await Promise.all([
          readPublicLedger(net, contract),
          fetch(indexerFor(net).http, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ query: "{ block { height } }" }),
          })
            .then((r) => r.json())
            .then((j: { data?: { block?: { height?: number } } }) => j.data?.block?.height ?? null)
            .catch(() => null),
        ]);
        if (!stop) setStats({ passes: l.passes, issuers: l.issuerCount, sites: l.sites.size(), block });
      } catch {
        if (!stop) setFailed(true);
      }
    })();
    return () => {
      stop = true;
    };
  }, [net, contract]);

  const item = (value: string, label: string) => (
    <div className="flex items-baseline gap-2">
      <span className="font-mono text-lg font-medium text-foreground tabular-nums">{value}</span>
      <span className="text-sm text-muted-foreground">{label}</span>
    </div>
  );

  return (
    <section aria-label={`Live from ${NET_LABEL[net]}`} className="border-y border-border bg-card">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-3 px-4 py-5 sm:px-6">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <span
            aria-hidden
            className={`h-2.5 w-2.5 rounded-full ${failed ? "bg-muted-foreground" : "animate-pulse bg-pass"}`}
          />
          Live on Midnight {NET_LABEL[net]}
        </p>
        {stats ? (
          <>
            {item(stats.passes.toString(), stats.passes === 1n ? "pass" : "passes")}
            {item(stats.issuers.toString(), stats.issuers === 1n ? "trusted issuer" : "trusted issuers")}
            {item(stats.sites.toString(), stats.sites === 1n ? "shop" : "shops")}
            {stats.block !== null && item(stats.block.toLocaleString("en-US"), "latest block")}
          </>
        ) : failed ? (
          <p className="text-sm text-muted-foreground">Couldn’t reach {NET_LABEL[net]} just now. The pages below still work.</p>
        ) : (
          <p className="text-sm text-muted-foreground">Reading the contract…</p>
        )}
        {contract && (
          <p className="text-sm text-muted-foreground sm:ml-auto">
            contract <span className="font-mono text-foreground">{shortHex(contract)}</span>
          </p>
        )}
      </div>
    </section>
  );
}

const STEPS = [
  {
    n: "01",
    title: "The shop asks",
    body: "Checkout stays locked. The shop sends you to your Helikia wallet with its site id and a one-time session.",
    img: "/landing/shop-locked.jpg",
    alt: "The demo wine shop with checkout locked and a Verify age with Helikia button",
  },
  {
    n: "02",
    title: "Your wallet proves",
    body: "Your credential never leaves the tab. A zero-knowledge proof checks the issuer’s signature and the “over 18” line, in about a minute.",
    img: "/landing/wallet.jpg",
    alt: "The Helikia wallet with the credential card, every field hidden except Over 18: Yes",
  },
  {
    n: "03",
    title: "Midnight records one line",
    body: "The contract verifies the proof and writes only: this session at this shop passed. The shop unlocks checkout.",
    img: null,
    alt: "",
  },
  {
    n: "04",
    title: "Anyone can check",
    body: "An auditor, a judge or you can confirm the pass from the public record. No wallet needed.",
    img: "/landing/checker.jpg",
    alt: "The public checker showing a pass on Preprod",
  },
];

export function HomePage({ net, contract }: { net: Net; contract: string }) {
  const track = useRef<HTMLElement | null>(null);
  const cardBox = useRef<HTMLDivElement | null>(null);
  const wide = useMedia("(min-width: 1024px)");
  const progress = useTrackProgress(track, wide);
  const auto = useAutoRedact(cardBox, !wide, FIELD_COUNT);
  // Wide: the first sliver of scroll hides nothing; the fields go one by one after it.
  const redacted = wide ? Math.min(FIELD_COUNT, Math.floor(Math.max(0, progress - 0.08) / 0.18)) : auto;

  return (
    <div className="flex flex-col">
      {/* Hero: a tall track with the headline and card pinned while the fields redact. */}
      <section ref={track} className={wide ? "relative h-[220vh]" : "relative"}>
        <div className={wide ? "sticky top-0 flex min-h-screen items-center" : "flex items-center"}>
          <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.05fr_1fr]">
            <div className="flex flex-col gap-6">
              <p className="text-sm font-semibold text-pass">Private age checks on Midnight</p>
              <h1 className="text-5xl font-extrabold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">
                Prove you’re 18.
                <br />
                <span className="text-pass">Keep everything else.</span>
              </h1>
              <p className="max-w-xl text-lg text-muted-foreground">
                Helikia checks the signed mobile ID already on your phone inside a zero-knowledge proof. The website
                learns one fact, yes or no, and never holds an ID photo that could leak.
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <Button size="lg" onClick={() => navigate("/shop")}>
                  Try the demo shop
                </Button>
                <Link to="/verify" className="text-sm font-medium underline underline-offset-4">
                  Check a real pass
                </Link>
              </div>
              <p className="text-xs text-muted-foreground" aria-hidden={redacted >= FIELD_COUNT}>
                {redacted >= FIELD_COUNT ? " " : wide ? "Scroll to see what a shop learns" : "Watch what a shop learns"}
              </p>
            </div>
            <div ref={cardBox} className="flex justify-center lg:justify-end">
              <HeroCard redacted={redacted} />
            </div>
          </div>
        </div>
      </section>

      <LiveStrip net={net} contract={contract} />

      {/* Today vs Helikia */}
      <section className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-20 sm:px-6 md:grid-cols-2">
        <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-8">
          <p className="text-sm font-semibold text-muted-foreground">Today</p>
          <h2 className="text-3xl font-bold tracking-tight">A photo of your ID, kept by someone else.</h2>
          <p className="text-muted-foreground">
            Age checks mean uploading your licence and a selfie to a vendor. Those piles leak: about 70,000 ID photos may
            have been exposed through one of Discord’s vendors in 2025.
          </p>
        </div>
        <div className="flex flex-col gap-3 rounded-2xl border-2 border-pass bg-pass-soft p-8">
          <p className="text-sm font-semibold text-pass">With Helikia</p>
          <h2 className="text-3xl font-bold tracking-tight">One fact. Nothing to leak.</h2>
          <p className="text-foreground/80">
            The shop learns that a trusted issuer says you’re over 18, and nothing else. No name, no birth date, no
            document, not even which authority issued it.
          </p>
        </div>
      </section>

      {/* How a pass works */}
      <section className="border-t border-border bg-secondary">
        <div className="mx-auto flex max-w-6xl flex-col gap-12 px-4 py-20 sm:px-6">
          <div className="flex flex-col gap-3">
            <p className="text-sm font-semibold text-pass">How a pass works</p>
            <h2 className="max-w-3xl text-4xl font-bold tracking-tight">From “are you 18?” to an unlocked checkout.</h2>
          </div>
          <ol className="grid gap-6 md:grid-cols-2">
            {STEPS.map((s) => (
              <li key={s.n} className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card">
                <div className="aspect-[4/3] w-full border-b border-border bg-background">
                  {s.img ? (
                    <img src={s.img} alt={s.alt} className="h-full w-full object-contain" loading="lazy" />
                  ) : (
                    <div className="flex h-full flex-col justify-center gap-3 p-8 font-mono text-sm">
                      <p className="text-muted-foreground">// the only thing written on chain</p>
                      <p>
                        <span className="text-pass">sessions</span>[315cb795…aa80] = <span className="text-pass">vinoteca</span>
                      </p>
                      <p className="text-muted-foreground">passes += 1</p>
                      <p className="mt-2 break-all text-xs text-muted-foreground">
                        tx 000d3d0bc2a6e3d4d516448972e2b2bd51ae101c18ec2b61013136b3eaf2f57a21
                      </p>
                    </div>
                  )}
                </div>
                <div className="flex flex-col gap-2 p-6">
                  <p className="font-mono text-sm text-muted-foreground">{s.n}</p>
                  <h3 className="text-xl font-semibold">{s.title}</h3>
                  <p className="text-muted-foreground">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="text-sm text-muted-foreground">
            Screens from the live app on Preprod. Every check in the contract is tested, and the code is open:{" "}
            <a className="underline underline-offset-4" href="https://github.com/Sam-Rytech/helikia">
              github.com/Sam-Rytech/helikia
            </a>
            .
          </p>
        </div>
      </section>

      {/* Closing call to action */}
      <section className="mx-auto flex w-full max-w-6xl flex-col items-start gap-6 px-4 py-24 sm:px-6">
        <h2 className="max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">
          See it work on a real chain.
        </h2>
        <p className="max-w-2xl text-lg text-muted-foreground">
          The demo shop and the public checker run live against Midnight {NET_LABEL[net]}. Open a pass that was proved
          from a browser wallet and read it straight from the record.
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <Button size="lg" onClick={() => navigate("/shop")}>
            Try the demo shop
          </Button>
          <Link
            to={`/verify?net=${net}&session=315cb7959ee11736a842ae753325788be6b8154fac0dedce460832080da3aa80`}
            className="text-sm font-medium underline underline-offset-4"
          >
            Open a real pass
          </Link>
        </div>
      </section>
    </div>
  );
}
