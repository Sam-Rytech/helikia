// The landing page's hero object: a mobile driving licence whose fields slide
// under redaction bars one by one as the visitor scrolls, until only
// "Over 18: Yes" is left lit. `redacted` is how many fields are covered (0-4).
// Sample data only: this person doesn't exist.

const FIELDS = [
  { label: "Name", value: "Amara Okafor" },
  { label: "Birth date", value: "14 March 2001" },
  { label: "Document", value: "TEST-DL-0417-2209" },
  { label: "Issued by", value: "Test licensing authority" },
];

export function HeroCard({ redacted }: { redacted: number }) {
  const done = redacted >= FIELDS.length;
  return (
    <figure
      className="hero-card relative w-full max-w-[520px] overflow-hidden rounded-2xl border border-border bg-card"
      aria-label={
        done
          ? "A mobile driving licence with every field hidden except Over 18: Yes"
          : "A mobile driving licence"
      }
    >
      <div className="flex items-baseline justify-between gap-4 border-b border-border bg-secondary px-6 py-4">
        <p className="font-semibold">Mobile driving licence</p>
        <p className="text-xs text-muted-foreground">on your phone</p>
      </div>
      <div className="grid gap-6 p-6 sm:grid-cols-[1fr_auto] sm:items-center">
        <dl className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
          {FIELDS.map((f, i) => {
            const covered = i < redacted;
            return (
              <div key={f.label} className="flex flex-col gap-1">
                <dt className="text-xs text-muted-foreground">{f.label}</dt>
                <dd className="relative min-h-7">
                  <span className={covered ? "text-transparent select-none" : "font-medium"}>{f.value}</span>
                  <span aria-hidden className="redact-bar" data-on={covered ? "1" : "0"} />
                </dd>
              </div>
            );
          })}
        </dl>
        <div className="over18" data-lit={done ? "1" : "0"}>
          <p className="text-xs font-medium">Over 18</p>
          <p className="text-4xl font-extrabold tracking-tight">Yes</p>
        </div>
      </div>
      <figcaption className="border-t border-border px-6 py-3 text-sm text-muted-foreground" aria-live="polite">
        {done ? "That’s all the shop learns." : "Everything a site sees today when you upload your ID."}
      </figcaption>
    </figure>
  );
}
