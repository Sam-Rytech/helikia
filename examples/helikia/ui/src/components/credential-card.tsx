// The holder's credential, drawn like the ID it stands for. Every attribute is
// covered by a redaction bar (that is all a site ever gets of it) except the
// one line a pass discloses: over 18, yes. "Show my details" uncovers the
// holder's own data on this device only.
import { useState } from "react";
import type { ImportedCredential } from "@/midnight/helikia-api";
import { shortHex } from "@/lib/helikia-public";

function Field({ label, value, open }: { label: string; value: string | null; open: boolean }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="min-h-6">
        {open ? (
          <span className="font-medium">{value ?? "Not on this credential"}</span>
        ) : (
          <span
            className="inline-block h-4 w-36 rounded-[2px] bg-redact align-middle"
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
    <figure className="overflow-hidden rounded-lg border border-border bg-card shadow-[0_1px_0_rgba(29,36,34,0.06)]">
      <div className="flex items-baseline justify-between gap-4 border-b border-border bg-secondary px-5 py-3">
        <p className="font-semibold">Mobile driving licence</p>
        <p className="text-xs text-muted-foreground">Test credential (ISO 18013-5 format)</p>
      </div>
      <div className="grid gap-5 px-5 py-5 sm:grid-cols-[1fr_auto]">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
          <Field label="Given name" value={cred.givenName} open={open} />
          <Field label="Family name" value={cred.familyName} open={open} />
          <Field label="Birth date" value={cred.birthDate} open={open} />
          <Field label="Issued by" value={`Test issuer ${shortHex(cred.issuerKeyHex)}`} open={open} />
        </dl>
        <div
          className={
            cred.over18
              ? "flex flex-col justify-center rounded-md border-2 border-pass bg-pass-soft px-5 py-4 text-pass"
              : "flex flex-col justify-center rounded-md border-2 border-border bg-secondary px-5 py-4 text-muted-foreground"
          }
        >
          <p className="text-xs font-medium">Over 18</p>
          <p className="text-3xl font-extrabold tracking-tight">{cred.over18 ? "Yes" : "No"}</p>
          <p className="mt-1 max-w-[12rem] text-xs">
            {cred.over18 ? "The only thing a site learns from a pass." : "This credential can't pass an 18+ check."}
          </p>
        </div>
      </div>
      <figcaption className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3 text-sm">
        <span className="text-muted-foreground">
          {cred.displayName}, valid until {cred.validUntil.slice(0, 10) || "unknown"}
        </span>
        <span className="flex gap-4">
          <button type="button" className="underline underline-offset-4" onClick={() => setOpen((o) => !o)}>
            {open ? "Hide my details" : "Show my details"}
          </button>
          <button type="button" className="text-muted-foreground underline underline-offset-4" onClick={onRemove}>
            Remove
          </button>
        </span>
      </figcaption>
    </figure>
  );
}
