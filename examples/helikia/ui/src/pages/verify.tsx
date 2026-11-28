// /verify: the public checker. No wallet, no Helikia server: it reads the
// contract's public ledger straight from a Midnight indexer, so anyone can
// confirm a pass, and see that nothing else about the holder is there.
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-2">
        <h2 className="text-2xl font-bold tracking-tight">Check a pass</h2>
        <p className="max-w-prose text-muted-foreground">
          {import.meta.env.VITE_PREPROD_INDEXER_PROXY && net === "preprod"
            ? `Read Helikia's public record on ${NET_LABEL[net]} from a Midnight indexer, through this site's read-only proxy (it only adds the indexer's access key). No wallet needed. Run the app locally to read the indexer directly.`
            : `Read Helikia's public record on ${NET_LABEL[net]} directly from a Midnight indexer. No wallet, and no Helikia server in between.`}
        </p>
      </section>

      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void check();
        }}
      >
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Contract address</span>
          <Input className="font-mono" value={address} onChange={(e) => setAddress(e.target.value)} spellCheck={false} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Session id (optional)</span>
          <Input
            className="font-mono"
            value={session}
            onChange={(e) => setSession(e.target.value)}
            placeholder="The session the shop showed"
            spellCheck={false}
          />
        </label>
        <div>
          <Button type="submit" disabled={loading || !address.trim()}>
            {loading ? "Reading the ledger" : "Check"}
          </Button>
        </div>
      </form>

      {problem && <p className="text-sm text-destructive">{problem}</p>}

      {result && (
        <section aria-live="polite" className="flex flex-col gap-5">
          {result.session && (
            <div
              className={
                result.site
                  ? "rounded-lg border-2 border-pass bg-pass-soft p-5 text-pass"
                  : "rounded-lg border-2 border-border bg-card p-5"
              }
            >
              {result.site ? (
                <>
                  <p className="text-lg font-semibold">This session passed the 18+ check</p>
                  <p className="mt-1 break-all text-sm">for {siteName(result.site)}</p>
                </>
              ) : (
                <>
                  <p className="text-lg font-semibold">No pass for this session</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Either nobody has proved for it yet, or the id is for another contract or network.
                  </p>
                </>
              )}
            </div>
          )}

          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-y border-border py-4 text-sm">
            <dt className="text-muted-foreground">Passes recorded</dt>
            <dd className="tabular-nums">{result.ledger.passes.toString()}</dd>
            <dt className="text-muted-foreground">Trusted issuers</dt>
            <dd className="tabular-nums">{result.ledger.issuerCount.toString()}</dd>
            <dt className="text-muted-foreground">Registered sites</dt>
            <dd className="tabular-nums">{result.ledger.sites.size().toString()}</dd>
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
