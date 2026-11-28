// "/": Helikia's front door. A graded film hero, then the page's one scroll
// moment (a licence redacted down to an 18+ seal), today vs Helikia, the route
// a pass travels, and a closing band. All copy lives in src/content.ts.
import { useEffect, useRef } from "react";
import { Hero, usePasses } from "@/components/landing/hero";
import { RedactionStage } from "@/components/landing/redaction-stage";
import { Closing, Compare, Route, useReveals } from "@/components/landing/sections";
import type { Net } from "@/lib/helikia-public";
import { startScroll } from "@/lib/scroll-engine";

export function HomePage({ net, contract }: { net: Net; contract: string }) {
  const root = useRef<HTMLDivElement>(null);
  const passes = usePasses(net, contract);
  useEffect(() => startScroll(), []);
  useReveals(root);

  return (
    <div ref={root} className="bg-night text-cream">
      <Hero passes={passes} />
      <RedactionStage />
      <Compare />
      <Route />
      <Closing net={net} contract={contract} passes={passes} />
    </div>
  );
}
