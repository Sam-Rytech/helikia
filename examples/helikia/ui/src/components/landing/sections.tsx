// The landing page below the scroll stage: today vs Helikia, the drawn route a
// pass travels, and the closing band with the fitted wordmark and footer.
import { useEffect, useRef, useState } from "react";
import { closing, compare, footer, nav, route } from "@/content";
import { fitText } from "@/lib/fit-text";
import { type Net, NET_LABEL, shortHex } from "@/lib/helikia-public";
import { drive } from "@/lib/scroll-engine";
import { clamp, easeOutCubic, range } from "@/lib/scroll-math";
import { Mark, SiteLink } from "./hero";

/** Adds .is-in to every .reveal inside root once it scrolls into view. */
export function useReveals(root: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const items = [...el.querySelectorAll<HTMLElement>(".reveal")];
    if (typeof IntersectionObserver === "undefined") {
      items.forEach((i) => i.classList.add("is-in"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("is-in");
            io.unobserve(e.target);
          }
        }),
      { rootMargin: "0px 0px -12% 0px" },
    );
    items.forEach((i) => io.observe(i));
    return () => io.disconnect();
  }, [root]);
}

function Doc({ side }: { side: "today" | "helikia" }) {
  const d = compare[side];
  const ours = side === "helikia";
  return (
    <article
      className={`reveal flex flex-col rounded-[28px] border p-6 sm:p-8 ${
        ours ? "border-gold bg-umber" : "border-bronze bg-transparent"
      }`}
    >
      <p className={`hud ${ours ? "text-bright" : "text-cream/60"}`}>{d.tag}</p>
      <h3 className="mt-4 text-[clamp(22px,2.2vw,32px)] font-medium leading-tight tracking-[-0.02em]">{d.heading}</h3>
      <dl className="mt-6 divide-y divide-bronze border-y border-bronze font-mono text-[13px]">
        {d.lines.map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-4 py-3">
            <dt className="truncate text-cream/75">{k}</dt>
            <dd className={ours ? "shrink-0 text-bright" : "shrink-0 text-cream"}>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-6 text-[15px] leading-relaxed text-cream/70">{d.note}</p>
    </article>
  );
}

export function Compare() {
  return (
    <section className="px-[3vw] py-[clamp(80px,14vh,160px)]" aria-labelledby="compare-title">
      <p className="hud reveal text-gold">{compare.kicker}</p>
      <h2
        id="compare-title"
        className="reveal mt-4 max-w-4xl text-[clamp(34px,5vw,80px)] font-medium leading-[0.98] tracking-[-0.035em]"
      >
        {compare.title} <em className="serif text-bright">{compare.serif}</em>
      </h2>
      <div className="mt-12 grid gap-5 md:grid-cols-2 lg:mt-16">
        <Doc side="today" />
        <Doc side="helikia" />
      </div>
    </section>
  );
}

// Beats: 0.06–0.92 the three legs draw one after another; each stop lights as the line reaches it.
const WINDOW = [0.06, 0.92] as const;
const NODES = [150, 450, 750, 1050];
const LEGS = ["M150 100 C 250 15, 350 15, 450 100", "M450 100 C 550 185, 650 185, 750 100", "M750 100 C 850 15, 950 15, 1050 100"];

const clock = (s: number) => {
  const n = Math.round(s);
  return `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
};

export function Route() {
  const stage = useRef<HTMLElement>(null);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const legs = [...el.querySelectorAll<SVGPathElement>("[data-leg]")];
    const nodes = [...el.querySelectorAll<SVGCircleElement>("[data-node]")];
    const shots = [...el.querySelectorAll<HTMLElement>("[data-shot]")];
    const rider = el.querySelector<SVGGElement>("[data-rider]")!;
    const time = el.querySelector<HTMLElement>("[data-clock]")!;
    const bars = [...el.querySelectorAll<HTMLElement>("[data-bar]")];
    let current = -1;

    return drive(el, (p) => {
      const u = range(p, ...WINDOW) * legs.length; // 0..3
      const leg = clamp(Math.floor(u), 0, legs.length - 1);
      legs.forEach((path, i) => {
        const k = easeOutCubic(clamp(u - i));
        path.style.strokeDashoffset = String(1 - k);
        if (i === leg) {
          const pt = path.getPointAtLength(path.getTotalLength() * k);
          rider.setAttribute("transform", `translate(${pt.x} ${pt.y})`);
        }
      });
      nodes.forEach((n, i) => n.setAttribute("fill", u >= i - 0.02 ? "var(--bright)" : "var(--night)"));

      // The clock follows the leg it belongs to: proving (leg 2) is where the minute goes.
      const t = route.stops;
      const legT = (i: number) => t[i]!.t + (t[i + 1]!.t - t[i]!.t) * easeOutCubic(clamp(u - i));
      time.textContent = clock(u <= 1 ? legT(0) : u <= 2 ? legT(1) : legT(2));

      const next = Math.min(route.stops.length - 1, Math.floor(u + 0.5));
      shots.forEach((s, i) => (s.style.opacity = i === next ? "1" : "0"));
      if (next !== current) {
        current = next;
        bars.forEach((b, i) => (b.style.background = i <= next ? "var(--bright)" : "var(--bronze)"));
        setStep(next);
      }
    });
  }, []);

  const s = route.stops[step]!;

  return (
    <section ref={stage} className="relative h-[360svh]" aria-labelledby="route-title">
      <div className="sticky top-0 flex h-svh flex-col justify-center gap-[3vh] overflow-hidden px-[3vw] py-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="hud text-gold">{route.kicker}</p>
            <h2 id="route-title" className="mt-3 max-w-3xl text-[clamp(26px,3.4vw,52px)] font-medium leading-[1.02] tracking-[-0.03em]">
              {route.title} <em className="serif text-bright">{route.serif}</em>
            </h2>
          </div>
          <p className="text-right" aria-hidden>
            <span className="hud block text-cream/60">{route.clockLabel}</span>
            <span data-clock className="font-mono text-[clamp(28px,3vw,44px)] tabular text-cream">
              00:00
            </span>
          </p>
        </div>

        <div className="mx-auto w-full max-w-[min(100%,115svh)]">
          <svg viewBox="0 0 1200 200" className="w-full" role="img" aria-label="The route of a pass: the shop, your wallet, Midnight, anyone.">
            <g fill="none" stroke="var(--cream)" strokeOpacity="0.12" strokeWidth="1.5" strokeDasharray="3 7">
              {LEGS.map((d) => (
                <path key={d} d={d} />
              ))}
            </g>
            <g fill="none" stroke="var(--bright)" strokeWidth="2.5" strokeLinecap="round">
              {LEGS.map((d) => (
                <path key={d} data-leg d={d} pathLength={1} strokeDasharray="1 1" strokeDashoffset="1" />
              ))}
            </g>
            {NODES.map((x) => (
              <circle key={x} data-node cx={x} cy="100" r="9" fill="var(--night)" stroke="var(--gold)" strokeWidth="2" />
            ))}
            <g data-rider transform="translate(150 100)">
              <circle r="18" fill="var(--bright)" opacity="0.18" />
              <circle r="6" fill="var(--cream)" />
            </g>
          </svg>
          <ol className="grid grid-cols-4 text-center">
            {route.stops.map((st, i) => (
              <li key={st.label} className={`hud ${i === step ? "text-bright" : "text-cream/60"}`}>
                {st.label}
              </li>
            ))}
          </ol>
        </div>

        <div className="grid items-center gap-5 md:grid-cols-[1.25fr_1fr] md:gap-[4vw]">
          <div className="relative aspect-[16/10] max-h-[32svh] w-full overflow-hidden rounded-[22px] border border-bronze bg-umber md:max-h-[38svh]">
            {route.stops.map((st, i) => (
              <div key={st.label} data-shot className="absolute inset-0" style={{ opacity: i === 0 ? 1 : 0 }}>
                {st.img ? (
                  <img src={st.img} alt={i === step ? st.alt : ""} className="h-full w-full object-cover object-top" loading="lazy" />
                ) : (
                  <div className="flex h-full flex-col justify-center gap-3 p-6 font-mono text-[13px] sm:p-10 sm:text-base">
                    <p className="text-cream/60">{route.chain.comment}</p>
                    <p>
                      <span className="text-bright">sessions</span>[315cb795…aa80] = <span className="text-bright">vinoteca</span>
                    </p>
                    <p className="text-cream/75">passes += 1</p>
                    <p className="mt-2 break-all text-[11px] text-cream/60">{route.chain.tx}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
          <div aria-live="polite">
            <div className="flex gap-1.5" aria-hidden>
              {route.stops.map((st) => (
                <span key={st.label} data-bar className="h-[3px] w-8 rounded-full bg-bronze" />
              ))}
            </div>
            <p className="hud mt-4 text-cream/60">
              {String(step + 1).padStart(2, "0")} / {String(route.stops.length).padStart(2, "0")}
            </p>
            <h3 className="mt-2 text-[clamp(22px,2.4vw,36px)] font-medium tracking-[-0.02em]">{s.title}</h3>
            <p className="mt-2 max-w-md text-[15px] leading-relaxed text-cream/70 sm:text-base">{s.body}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Closing({ net, contract, passes }: { net: Net; contract: string; passes: string | null }) {
  const mark = useRef<HTMLSpanElement>(null);
  useEffect(() => (mark.current ? fitText(mark.current) : undefined), []);

  return (
    <section className="px-[3vw] pt-[clamp(80px,14vh,160px)]" aria-labelledby="closing-title">
      <div className="flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 id="closing-title" className="reveal max-w-3xl text-[clamp(34px,5vw,80px)] font-medium leading-[0.98] tracking-[-0.035em]">
            {closing.title} <em className="serif text-bright">{closing.serif}</em> {closing.titleEnd}
          </h2>
          <p className="reveal mt-5 max-w-xl text-[15px] leading-relaxed text-cream/70 sm:text-base">{closing.body}</p>
        </div>
        <div className="reveal flex flex-wrap items-center gap-5">
          <SiteLink href={closing.primary.href} className="cta-pill rounded-full bg-bright hover:bg-cream px-6 py-3.5 font-medium text-night">
            {closing.primary.label}
          </SiteLink>
          <SiteLink href={closing.secondary.href} className="nav-link font-medium">
            {closing.secondary.label}
          </SiteLink>
        </div>
      </div>

      <div className="mt-[clamp(56px,10vh,120px)] overflow-hidden" aria-hidden>
        <span ref={mark} className="inline-block whitespace-nowrap pb-[0.12em] font-medium leading-[0.8] tracking-[-0.055em] text-bright">
          {closing.wordmark}
        </span>
      </div>

      <footer className="grid gap-6 border-t border-bronze py-8 text-sm md:grid-cols-[1fr_auto_auto] md:items-center md:gap-10">
        <div className="flex flex-col gap-1.5">
          <p className="flex items-center gap-2.5 text-cream/80">
            <Mark className="h-5 w-5" />
            {footer.note}
          </p>
          <p className="hud text-cream/60">{footer.built}</p>
        </div>
        <dl className="hud grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-cream/60">
          <dt>network</dt>
          <dd className="text-cream">midnight {NET_LABEL[net].toLowerCase()}</dd>
          {contract && (
            <>
              <dt>contract</dt>
              <dd className="text-cream">{shortHex(contract)}</dd>
            </>
          )}
          <dt>passes</dt>
          <dd className="text-bright">{passes ?? "—"}</dd>
        </dl>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
          {nav.links.slice(1).map((l) => (
            <SiteLink key={l.label} href={l.href} className="nav-link text-cream/80">
              {l.label}
            </SiteLink>
          ))}
        </nav>
      </footer>
    </section>
  );
}
