// One requestAnimationFrame loop for the landing page. Lenis advances first,
// then each scroll-driven section reads its own position and writes styles
// straight onto its elements, so nothing re-renders React while scrolling.
import Lenis from "lenis";
import { pinProgress } from "./scroll-math";

type Frame = (time: number) => void;
const subscribers = new Set<Frame>();
let lenis: Lenis | null = null;

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);

/** Start once. Returns a stop function. Reduced motion keeps native scrolling. */
export function startScroll(): () => void {
  if (!prefersReducedMotion()) lenis = new Lenis({ lerp: 0.09, smoothWheel: true, wheelMultiplier: 0.9 });
  let raf = 0;
  const loop = (time: number) => {
    lenis?.raf(time);
    subscribers.forEach((fn) => fn(time));
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return () => {
    cancelAnimationFrame(raf);
    lenis?.destroy();
    lenis = null;
  };
}

export function onFrame(fn: Frame): () => void {
  subscribers.add(fn);
  return () => {
    subscribers.delete(fn);
  };
}

/** Run render(p) for one pinned section, only while it's on screen and only when p moved. */
export function drive(section: Element, render: (p: number, rect: DOMRect, vh: number) => void): () => void {
  let last = -1;
  return onFrame(() => {
    const { p, rect, vh } = pinProgress(section);
    if (rect.bottom < 0 || rect.top > vh) return;
    if (Math.abs(p - last) < 0.00005) return;
    last = p;
    render(p, rect, vh);
  });
}

/** In-page links glide through Lenis instead of jumping. */
export function scrollToTarget(target: string | number) {
  const el = typeof target === "number" ? target : document.querySelector<HTMLElement>(target);
  if (el == null) return;
  if (lenis) lenis.scrollTo(el, { duration: 1.6 });
  else if (typeof el === "number") window.scrollTo({ top: el });
  else el.scrollIntoView();
}
