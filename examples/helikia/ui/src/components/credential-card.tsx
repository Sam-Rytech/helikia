// The holder's credential, drawn as the same licence the landing page redacts.
// Every attribute is covered by a redaction bar (that is all a site ever gets
// of it) except the one line a pass discloses: over 18. "Show my details"
// uncovers the holder's own data on this device only.
import { useState } from "react";
import { Seal } from "@/components/seal";
import type { ImportedCredential } from "@/midnight/helikia-api";
import { shortHex } from "@/lib/helikia-public";

function Field({ label, value, open, wide }: { label: string; value: string | null; open: boolean; wide?: boolean }) {
  return (
    <div className={wide ? "col-span-2" : undefined}>
      <dt className="hud text-[0.6rem] text-cream/60">{label}</dt>
      <dd className="mt-1 min-h-6 text-[15px] font-medium">
        {open ? (
          <span>{value ?? "Not on this credential"}</span>
        ) : (
          <span
            className="inline-block h-5 w-full max-w-[11rem] rounded-[2px] bg-redact align-middle"
            role="img"
            aria-label={`${label}: hidden, stays on this device`}
          />
        )}
      </dd>
    </div>
  );
}

export function CredentialCard({ cred, onRemove }: { cred: ImportedCredential; onRemove: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <figure className="relative overflow-hidden rounded-[28px] border border-ochre bg-bronze text-cream">
      <div className="flex items-center justify-between gap-4 border-b border-ochre px-6 py-4">
        <p className="font-medium">Mobile driving licence</p>
        <p className="hud text-cream/60">test credential · ISO 18013-5</p>
      </div>
      <div className="grid gap-6 px-6 py-6 sm:grid-cols-[auto_1fr_auto] sm:items-center">
        <div className="hidden h-[120px] w-[94px] overflow-hidden rounded-md bg-umber sm:block" aria-hidden>
          {open ? (
            <svg viewBox="0 0 104 132" className="h-full w-full">
              <circle cx="52" cy="50" r="22" fill="var(--ochre)" />
              <path d="M12 132c4-30 22-44 40-44s36 14 40 44z" fill="var(--ochre)" />
            </svg>
          ) : (
            <div className="h-full w-full bg-redact" />
          )}
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
          <Field label="Given name" value={cred.givenName} open={open} />
          <Field label="Family name" value={cred.familyName} open={open} />
          <Field label="Birth date" value={cred.birthDate} open={open} />
          <Field label="Issued by" value={`Test issuer ${shortHex(cred.issuerKeyHex)}`} open={open} />
        </dl>
        {cred.over18 ? (
          <div className="flex items-center gap-4 sm:flex-col sm:gap-2 sm:text-center">
            <Seal className="h-24 w-24 shrink-0 -rotate-6" />
            <p className="max-w-[12rem] text-xs text-cream/70">
              Over 18: yes. The only thing a site learns from a pass.
            </p>
          </div>
        ) : (
          <div className="rounded-md border border-dashed border-ochre px-4 py-3 text-sm text-cream/70">
            <p className="hud">Over 18</p>
            <p className="mt-1 text-2xl font-medium text-cream">No</p>
            <p className="mt-1 max-w-[12rem] text-xs">This credential can't pass an 18+ check.</p>
          </div>
        )}
      </div>
      <figcaption className="flex flex-wrap items-center justify-between gap-3 border-t border-ochre bg-umber/60 px-6 py-3 text-sm">
        <span className="text-cream/70">
          {cred.displayName}, valid until {cred.validUntil.slice(0, 10) || "unknown"}
        </span>
        <span className="flex gap-5">
          <button type="button" className="nav-link" onClick={() => setOpen((o) => !o)}>
            {open ? "Hide my details" : "Show my details"}
          </button>
          <button type="button" className="nav-link text-cream/70" onClick={onRemove}>
            Remove
          </button>
        </span>
      </figcaption>
    </figure>
  );
}
