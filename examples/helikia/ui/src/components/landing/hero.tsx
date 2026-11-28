// The hero: a full-screen graded film, three oversized lowercase words
// staggered across it, a short lede, and three numbers pinned to the corners.
// The words rise out of masks once on load (GSAP, skipped for reduced motion).
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { hero, nav } from "@/content";
import { type Net, readPublicLedger } from "@/lib/helikia-public";
import { navigate } from "@/lib/router";
import { prefersReducedMotion, scrollToTarget } from "@/lib/scroll-engine";

gsap.registerPlugin(useGSAP);

export function SiteLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  const external = /^https?:/.test(href);
  return (
    <a
      href={href}
      className={className}
      {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
      onClick={(e) => {
        if (external) return;
        e.preventDefault();
        if (href.startsWith("#")) scrollToTarget(href);
        else navigate(href);
      }}
    >
      {children}
    </a>
  );
}

export function Mark({ className = "h-6 w-6" }: { className?: string }) {
  // The seal: a gold ring around a bright core. Same shape as the "18+" stamp further down.
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <circle cx="16" cy="16" r="14" fill="none" stroke="var(--gold)" strokeWidth="2" />
      <circle cx="16" cy="16" r="9" fill="none" stroke="var(--gold)" strokeWidth="1" strokeDasharray="1.5 2" />
      <circle cx="16" cy="16" r="5" fill="var(--bright)" />
    </svg>
  );
}

export function usePasses(net: Net, contract: string): string | null {
  const [n, setN] = useState<string | null>(null);
  useEffect(() => {
    if (!contract) return;
    let stop = false;
    readPublicLedger(net, contract)
      .then((l) => !stop && setN(l.passes.toString()))
      .catch(() => {});
    return () => {
      stop = true;
    };
  }, [net, contract]);
  return n;
}

export function Hero({ passes }: { passes: string | null }) {
  const root = useRef<HTMLElement>(null);
  const film = useRef<HTMLVideoElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".word-inner", { yPercent: 112, duration: 1.5, stagger: 0.14, ease: "power4.out", delay: 0.1 });
        gsap.from(".hero-fade", { autoAlpha: 0, y: 14, duration: 1.1, stagger: 0.08, ease: "power3.out", delay: 0.55 });
      });
    },
    { scope: root },
  );

  // The film is ambient; with reduced motion it stays on its first frame.
  useEffect(() => {
    const v = film.current;
    if (!v) return;
    if (prefersReducedMotion()) v.pause();
    else v.play().catch(() => {});
  }, []);

  const [w1, w2, w3] = hero.words;
  const stat = (value: string, label: string) => (
    <>
      <span className="block text-[clamp(28px,3.4vw,52px)] font-medium leading-none tracking-[-0.03em] tabular text-cream">
        {value}
      </span>
      <span className="hud mt-2 block text-cream/80 [text-shadow:0_1px_10px_rgba(11,8,0,0.9)]">{label}</span>
    </>
  );

  return (
    <section ref={root} className="relative h-svh min-h-[640px] overflow-hidden bg-night text-cream" aria-label="Helikia">
      <video
        ref={film}
        className="hero-film absolute inset-0 h-full w-full object-cover"
        src="/hero.mp4"
        muted
        loop
        playsInline
        preload="auto"
        aria-hidden
      />

      {/* Nav */}
      <header className="hero-fade absolute inset-x-0 top-0 z-20 flex items-center justify-between px-[3vw] py-5">
        <SiteLink href="/" className="flex items-center gap-2.5 text-lg font-medium tracking-[-0.02em]">
          <Mark />
          {nav.brand}
        </SiteLink>
        <nav aria-label="Site" className="hidden items-center gap-8 text-sm md:flex">
          {nav.links.map((l) => (
            <SiteLink key={l.label} href={l.href} className="nav-link">
              {l.label}
            </SiteLink>
          ))}
        </nav>
        <SiteLink
          href={nav.cta.href}
          className="cta-pill rounded-full bg-bright hover:bg-cream px-5 py-2.5 text-sm font-medium text-night"
        >
          {nav.cta.label}
        </SiteLink>
      </header>

      <h1 className="sr-only">Prove your age, only your age.</h1>
      <div aria-hidden>
        <span className="display-word absolute left-[3vw] top-[13vh] block overflow-hidden pb-[0.2em] -mb-[0.2em]">
          <span className="word-inner block">{w1}</span>
        </span>
        <span className="display-word absolute right-[3vw] top-[37vh] block overflow-hidden pb-[0.2em] -mb-[0.2em]">
          <span className="word-inner block">{w2}</span>
        </span>
        <span className="display-word absolute left-[24vw] top-[61vh] block overflow-hidden pb-[0.2em] -mb-[0.2em]">
          <span className="word-inner block text-bright">{w3}</span>
        </span>
      </div>

      <p className="hero-fade absolute left-[3vw] top-[47vh] [text-shadow:0_1px_14px_rgba(11,8,0,0.9)] max-w-[44vw] text-[15px] leading-snug text-cream/85 sm:max-w-[300px] sm:text-base">
        {hero.lede}
      </p>

      <div className="hero-fade absolute right-[3vw] top-[14vh] max-w-[30vw] text-right sm:max-w-none">
        {stat(passes ?? hero.stats.live.fallback, hero.stats.live.label)}
        <span className="hud mt-1 inline-flex items-center gap-1.5 text-bright">
          <span className="h-1.5 w-1.5 rounded-full bg-bright" aria-hidden />
          {passes ? "live" : "last read"}
        </span>
      </div>
      <div className="hero-fade absolute bottom-[5vh] left-[3vw]">{stat(hero.stats.stored.value, hero.stats.stored.label)}</div>
      <div className="hero-fade absolute bottom-[5vh] right-[3vw] text-right">
        {stat(hero.stats.prove.value, hero.stats.prove.label)}
      </div>
    </section>
  );
}
