// /verify: the public checker. No wallet, no Helikia server: it reads the
// contract's public ledger straight from a Midnight indexer, so anyone can
// confirm a pass, and see that nothing else about the holder is there.
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Seal } from "@/components/seal";
import {
  DEMO_SITE_LABEL,
  DEMO_SITE_NAME,
  NET_LABEL,
  type Net,
  fromHex,
  readPublicLedger,
  rememberContract,
  siteIdOf,
  toHex,
} from "@/lib/helikia-public";
import type { Ledger } from "@/midnight/contract";

type Result = { ledger: Ledger; session: string | null; site: string | null };

export function VerifyPage({ net, contract }: { net: Net; contract: string }) {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const [address, setAddress] = useState(contract);
  const [session, setSession] = useState(params.get("session") ?? "");
  const [result, setResult] = useState<Result | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [demoSite, setDemoSite] = useState<string | null>(null);

  useEffect(() => {
    void siteIdOf(DEMO_SITE_NAME).then((d) => setDemoSite(toHex(d)));
  }, []);
  useEffect(() => setAddress(contract), [contract]);

  async function check() {
    setProblem(null);
    setLoading(true);
    try {
      const l = await readPublicLedger(net, address);
      rememberContract(net, address.trim());
      let site: string | null = null;
      const s = session.trim().toLowerCase();
      if (s) {
        if (!/^[0-9a-f]{64}$/.test(s)) throw new Error("A session id is 64 hex characters.");
        const key = fromHex(s);
        site = l.sessions.member(key) ? toHex(l.sessions.lookup(key)) : null;
      }
      setResult({ ledger: l, session: s || null, site });
    } catch (e) {
      setResult(null);
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  // Check straight away when opened from the shop with a session.
  useEffect(() => {
    if (params.get("session") && contract) void check();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const siteName = (hex: string) => (hex === demoSite ? `${DEMO_SITE_LABEL}, ${DEMO_SITE_NAME}` : hex);

  const proxied = Boolean(import.meta.env.VITE_PREPROD_INDEXER_PROXY) && net === "preprod";

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-4">
        <p className="hud text-muted-foreground">public checker · midnight {NET_LABEL[net].toLowerCase()}</p>
        <h1 className="text-[clamp(36px,6vw,72px)] font-medium leading-[0.98] tracking-[-0.035em]">
          Check a <em className="serif text-ochre">pass</em>
        </h1>
        <p className="max-w-prose text-muted-foreground">
          {proxied
            ? `Read Helikia's public record on ${NET_LABEL[net]} from a Midnight indexer, through this site's read-only proxy (it only adds the indexer's access key). No wallet needed. Run the app locally to read the indexer directly.`
            : `Read Helikia's public record on ${NET_LABEL[net]} directly from a Midnight indexer. No wallet, and no Helikia server in between.`}
        </p>
      </section>

      <form
        className="flex flex-col gap-5 rounded-[22px] border border-border p-6"
        onSubmit={(e) => {
          e.preventDefault();
          void check();
        }}
      >
        <label className="flex flex-col gap-2">
          <span className="hud text-muted-foreground">Contract address</span>
          <Input className="font-mono" value={address} onChange={(e) => setAddress(e.target.value)} spellCheck={false} />
        </label>
        <label className="flex flex-col gap-2">
          <span className="hud text-muted-foreground">Session id (optional)</span>
          <Input
            className="font-mono"
            value={session}
            onChange={(e) => setSession(e.target.value)}
            placeholder="The session the shop showed"
            spellCheck={false}
          />
        </label>
        <div>
          <Button type="submit" size="lg" disabled={loading || !address.trim()}>
            {loading ? "Reading the ledger" : "Check"}
          </Button>
        </div>
      </form>

      {problem && <p className="text-sm text-destructive">{problem}</p>}

      {result && (
        <section aria-live="polite" className="flex flex-col gap-6">
          {result.session &&
            (result.site ? (
              <article className="engraved unlock-reveal rounded-[6px] px-6 py-10 text-center sm:px-12">
                <p className="hud text-ochre">certificate of a pass · read from the public record</p>
                <Seal variant="emboss" className="mx-auto mt-6 h-36 w-36 drop-shadow-[0_6px_14px_rgba(122,82,0,0.25)]" />
                <h2 className="mt-6 text-[clamp(24px,3vw,36px)] font-medium tracking-[-0.02em]">
                  This session passed the 18+ <em className="serif text-ochre">check</em>
                </h2>
                <p className="mt-2 break-all text-sm text-muted-foreground">for {siteName(result.site)}</p>
                <dl className="mx-auto mt-8 grid max-w-md grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t border-border pt-5 text-left font-mono text-xs">
                  <dt className="text-muted-foreground">session</dt>
                  <dd className="break-all">{result.session}</dd>
                  <dt className="text-muted-foreground">network</dt>
                  <dd>midnight {NET_LABEL[net].toLowerCase()}</dd>
                  <dt className="text-muted-foreground">holder</dt>
                  <dd>not recorded</dd>
                </dl>
              </article>
            ) : (
              <article className="rounded-[22px] border border-dashed border-border p-6">
                <h2 className="text-lg font-medium">No pass for this session</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Either nobody has proved for it yet, or the id is for another contract or network.
                </p>
              </article>
            ))}

          <dl className="grid grid-cols-3 divide-x divide-border border-y border-border text-center">
            {[
              ["Passes recorded", result.ledger.passes.toString()],
              ["Trusted issuers", result.ledger.issuerCount.toString()],
              ["Registered sites", result.ledger.sites.size().toString()],
            ].map(([k, v]) => (
              <div key={k} className="flex flex-col-reverse gap-1 py-5">
                <dt className="hud text-muted-foreground">{k}</dt>
                <dd className="text-3xl font-medium tabular-nums tracking-[-0.03em]">{v}</dd>
              </div>
            ))}
          </dl>

          <p className="max-w-prose text-sm text-muted-foreground">
            That's everything the chain holds about a pass: the site, a one-time session id, the hour and an
            unlinkable nullifier. No name, birth date, document or issuer.
          </p>
        </section>
      )}
    </div>
  );
}
