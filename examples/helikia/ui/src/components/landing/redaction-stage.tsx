// The page's scroll moment. A mobile driving licence is pinned while the
// visitor scrolls: every field is blacked out one by one, the machine-readable
// strip scrambles to filler, and a gold "18+" seal stamps on. That seal is
// all a shop learns. Sample data only: this person doesn't exist.
import { useEffect, useRef, useState } from "react";
import { redaction } from "@/content";
import { drive } from "@/lib/scroll-engine";
import { clamp, easeOutCubic, range, smoothstep } from "@/lib/scroll-math";

// Beats, as windows of the stage's progress (0..1):
// 0.00–0.10  the licence settles into place
// 0.12–0.62  fields black out one by one (photo first)
// 0.58–0.72  the MRZ strip scrambles to "<" from left to right
// 0.70–0.82  the seal stamps on; the licence dims behind it
// 0.80–0.92  the closing line resolves
const BEATS = {
  arrive: [0, 0.1],
  redact: [0.12, 0.62],
  mrz: [0.58, 0.72],
  seal: [0.7, 0.82],
  close: [0.8, 0.92],
} as const;
const STEP_EDGES = [0.12, 0.68]; // where the caption on the left changes

function scramble(line: string, k: number): string {
  const n = Math.round(line.length * k);
  return "<".repeat(n) + line.slice(n);
}

export function RedactionStage() {
  const stage = useRef<HTMLElement>(null);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const card = el.querySelector<HTMLElement>("[data-card]")!;
    const dim = el.querySelector<HTMLElement>("[data-dim]")!;
    const age = el.querySelector<HTMLElement>("[data-age]")!;
    const bars = [...el.querySelectorAll<HTMLElement>("[data-bar]")];
    const mrz = [...el.querySelectorAll<HTMLElement>("[data-mrz]")];
    const seal = el.querySelector<HTMLElement>("[data-seal]")!;
    const close = el.querySelector<HTMLElement>("[data-close]")!;
    const count = el.querySelector<HTMLElement>("[data-count]")!;
    const fill = el.querySelector<HTMLElement>("[data-fill]")!;
    let current = -1;

    return drive(el, (p) => {
      const a = easeOutCubic(range(p, ...BEATS.arrive));
      const s = smoothstep(range(p, ...BEATS.seal));
      card.style.opacity = String(0.35 + 0.65 * a);
      card.style.transform = `translate3d(0, ${(1 - a) * 6}vh, 0) rotate(${(1 - a) * -3}deg) scale(${0.94 + 0.06 * a})`;
      dim.style.filter = s > 0.001 ? `brightness(${1 - 0.45 * s})` : "";
      age.style.borderColor = s > 0.5 ? "var(--bright)" : "";
      age.style.filter = s > 0.001 ? `brightness(${1 / (1 - 0.45 * s)})` : "";

      const u = range(p, ...BEATS.redact) * bars.length;
      let covered = 0;
      bars.forEach((bar, i) => {
        const k = easeOutCubic(clamp(u - i));
        bar.style.transform = `scaleX(${k})`;
        if (k > 0.98) covered++;
      });
      const m = range(p, ...BEATS.mrz);
      mrz.forEach((line, i) => {
        line.textContent = scramble(redaction.mrz[i]!, clamp(m * 1.25 - i * 0.25));
      });

      seal.style.opacity = String(s);
      seal.style.transform = `translate(-50%, -50%) rotate(${-14 + 8 * s}deg) scale(${1.7 - 0.7 * easeOutCubic(s)})`;

      const c = easeOutCubic(range(p, ...BEATS.close));
      close.style.opacity = String(c);
      close.style.transform = `translate3d(0, ${(1 - c) * 18}px, 0)`;

      const shared = s > 0.5 ? 1 : redaction.fields.length + 1 - covered;
      count.textContent = String(shared).padStart(2, "0");
      fill.style.transform = `scaleX(${clamp(p / 0.92)})`;

      const next = p < STEP_EDGES[0]! ? 0 : p < STEP_EDGES[1]! ? 1 : 2;
      if (next !== current) {
        current = next;
        setStep(next);
      }
    });
  }, []);

  const caption = redaction.steps[step]!;

  return (
    <section ref={stage} id="how" className="relative h-[420svh] bg-night" aria-labelledby="redact-title">
      <div className="sticky top-0 flex h-svh flex-col overflow-hidden px-[3vw] pb-8 pt-20 lg:flex-row lg:items-center lg:gap-[6vw] lg:py-0">
        {/* Left: chapter caption and the readout */}
        <div className="relative z-10 flex shrink-0 flex-col gap-4 lg:w-[38%]">
          <p className="hud text-gold">{redaction.kicker}</p>
          <div aria-live="polite" className="min-h-[7.5rem] sm:min-h-[9rem]">
            <h2 id="redact-title" className="text-[clamp(28px,3.6vw,56px)] font-medium leading-[1.02] tracking-[-0.03em]">
              {caption.title} {caption.serif && <em className="serif text-bright">{caption.serif}</em>}
            </h2>
            <p className="mt-3 max-w-md text-[15px] leading-relaxed text-cream/70 sm:text-base">{caption.body}</p>
          </div>
          <div className="hidden items-end gap-4 sm:flex" aria-hidden>
            <span data-count className="text-[clamp(44px,5vw,80px)] font-medium leading-none tracking-[-0.04em] tabular text-cream">
              {String(redaction.fields.length + 1).padStart(2, "0")}
            </span>
            <span className="hud pb-2 text-cream/60">{redaction.countLabel}</span>
          </div>
          <div className="hidden h-px w-full max-w-md overflow-hidden bg-bronze sm:block" aria-hidden>
            <div data-fill className="h-full w-full origin-left bg-bright" style={{ transform: "scaleX(0)" }} />
          </div>
        </div>

        {/* Right: the licence */}
        <div className="relative flex flex-1 items-center justify-center pt-4 lg:pt-0">
          <figure
            data-card
            className="relative w-full max-w-[560px] origin-center rounded-[28px] border border-ochre bg-bronze p-5 text-cream shadow-[0_40px_120px_-40px_rgba(245,215,106,0.25)] sm:p-7"
            aria-label={redaction.cardLabel}
          >
            <div data-dim>
            <div className="flex items-center justify-between border-b border-ochre pb-3 sm:pb-4">
              <p className="text-sm font-medium tracking-[-0.01em] sm:text-base">{redaction.cardTitle}</p>
              <p className="hud text-cream/60">ISO 18013-5</p>
            </div>
            <div className="mt-4 grid grid-cols-[auto_1fr] gap-4 sm:mt-5 sm:gap-6">
              <div className="relative h-[92px] w-[72px] overflow-hidden rounded-md bg-umber sm:h-[132px] sm:w-[104px]">
                <svg viewBox="0 0 104 132" className="h-full w-full" aria-hidden>
                  <circle cx="52" cy="50" r="22" fill="var(--ochre)" />
                  <path d="M12 132c4-30 22-44 40-44s36 14 40 44z" fill="var(--ochre)" />
                </svg>
                <span data-bar className="absolute inset-0 origin-left bg-redact" style={{ transform: "scaleX(0)" }} />
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 sm:gap-y-3.5">
                {redaction.fields.map((f) => (
                  <div key={f.label} className={f.wide ? "col-span-2" : undefined}>
                    <dt className="hud text-[0.6rem] text-cream/60">{f.label}</dt>
                    <dd className="relative mt-0.5 text-[13px] font-medium sm:text-[15px]">
                      {f.value}
                      <span data-bar className="absolute -inset-x-1 -inset-y-0.5 origin-left rounded-[2px] bg-redact" style={{ transform: "scaleX(0)" }} />
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
            <div data-age className="mt-4 flex items-center justify-between rounded-md border border-ochre px-3 py-2 sm:mt-5">
              <span className="hud text-cream/60">age_over_18</span>
              <span className="hud text-bright">true</span>
            </div>
            <div className="mt-3 rounded-md bg-umber px-3 py-2 font-mono text-[10px] leading-relaxed tracking-[0.08em] text-cream/75 sm:text-xs" aria-hidden>
              {redaction.mrz.map((line) => (
                <p key={line} data-mrz className="truncate">
                  {line}
                </p>
              ))}
            </div>
            </div>

            {/* The seal */}
            <div
              data-seal
              className="pointer-events-none absolute left-1/2 top-1/2 h-[180px] w-[180px] sm:h-[230px] sm:w-[230px]"
              style={{ opacity: 0, transform: "translate(-50%, -50%) rotate(-14deg) scale(1.7)" }}
              aria-hidden
            >
              <svg viewBox="0 0 200 200" className="h-full w-full drop-shadow-[0_10px_30px_rgba(0,0,0,0.6)]">
                <defs>
                  <path id="seal-ring" d="M100 100 m-74 0 a74 74 0 1 1 148 0 a74 74 0 1 1 -148 0" />
                </defs>
                <circle cx="100" cy="100" r="96" fill="var(--bright)" />
                <circle cx="100" cy="100" r="88" fill="none" stroke="var(--night)" strokeWidth="1.5" />
                <circle cx="100" cy="100" r="60" fill="none" stroke="var(--night)" strokeWidth="1" strokeDasharray="2 3" />
                <text fill="var(--night)" fontFamily="JetBrains Mono, monospace" fontSize="11" letterSpacing="3.2">
                  <textPath href="#seal-ring" textLength="452" lengthAdjust="spacing">{redaction.sealRing}</textPath>
                </text>
                <text x="100" y="118" textAnchor="middle" fill="var(--night)" fontFamily="Inter Tight, sans-serif" fontWeight="600" fontSize="52" letterSpacing="-2">
                  18+
                </text>
              </svg>
            </div>
          </figure>
        </div>

        <p
          data-close
          className="absolute inset-x-0 bottom-[6svh] z-10 text-center text-[clamp(22px,2.6vw,40px)] font-medium tracking-[-0.03em]"
          style={{ opacity: 0 }}
        >
          {redaction.close.before} <em className="serif text-bright">{redaction.close.serif}</em>
        </p>
      </div>
    </section>
  );
}
