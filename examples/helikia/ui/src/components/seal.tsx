// The 18+ seal: the one fact a pass discloses, drawn as a stamp.
//   stamp   bright gold disc, night ink (the landing stage, the wallet, the shop)
//   emboss  cream disc with gold engraving (the checker's certificate)
import { useId } from "react";

const RING = "verified on midnight · over eighteen · ";

export function Seal({ variant = "stamp", className = "h-40 w-40" }: { variant?: "stamp" | "emboss"; className?: string }) {
  const id = useId().replace(/:/g, "");
  const stamp = variant === "stamp";
  const ink = stamp ? "var(--night)" : "var(--ochre)";
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden>
      <defs>
        <path id={`ring-${id}`} d="M100 100 m-74 0 a74 74 0 1 1 148 0 a74 74 0 1 1 -148 0" />
        {!stamp && (
          <radialGradient id={`emb-${id}`} cx="40%" cy="35%" r="70%">
            <stop offset="0%" stopColor="#fffaf0" />
            <stop offset="100%" stopColor="#f3dfa0" />
          </radialGradient>
        )}
      </defs>
      <circle cx="100" cy="100" r="96" fill={stamp ? "var(--bright)" : `url(#emb-${id})`} stroke={stamp ? "none" : "var(--gold)"} strokeWidth="2" />
      <circle cx="100" cy="100" r="88" fill="none" stroke={ink} strokeWidth="1.5" />
      <circle cx="100" cy="100" r="60" fill="none" stroke={ink} strokeWidth="1" strokeDasharray="2 3" />
      <text fill={ink} fontFamily="JetBrains Mono, monospace" fontSize="11">
        <textPath href={`#ring-${id}`} textLength="452" lengthAdjust="spacing">
          {RING}
        </textPath>
      </text>
      <text x="100" y="118" textAnchor="middle" fill={stamp ? "var(--night)" : "var(--umber)"} fontFamily="Inter Tight, sans-serif" fontWeight="600" fontSize="52" letterSpacing="-2">
        18+
      </text>
    </svg>
  );
}
