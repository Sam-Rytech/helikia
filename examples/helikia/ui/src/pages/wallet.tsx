// /wallet: the holder. Import a test credential (kept in this tab only), and
// when a site asks (?site=&session=), prove "over 18" for it with provePass.
// Needs a connected Midnight wallet: it pays the fee and, in wallet proving
// mode, builds the proof.
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CredentialCard } from "@/components/credential-card";
import { NoDustWarning } from "@/components/deployment-card";
import { ProvingSettings } from "@/components/proving-settings";
import { WalletWidget } from "@/components/wallet-widget";
import { useDustBalance } from "@/hooks/use-dust-balance";
import { useWallet } from "@/hooks/use-wallet";
import { errorMessage } from "@/lib/errors";
import {
  DEMO_SITE_LABEL,
  DEMO_SITE_NAME,
  NET_LABEL,
  type Net,
  chainNow,
  epochOf,
  fromHex,
  indexerFor,
  initialContract,
  shortHex,
  siteIdOf,
  toHex,
} from "@/lib/helikia-public";
import {
  type HelikiaContract,
  type ImportedCredential,
  joinHelikia,
  parseCredentialFile,
  precheckPass,
  provePassWith,
  readLedger,
} from "@/midnight/helikia-api";
import { createInitialPrivateState } from "@/midnight/contract";
import type { HelikiaProviders } from "@/midnight/providers";
import { useMidnightProviders } from "@/providers/midnight-providers";
import { DEFAULT_RELAY_URL } from "@/midnight/providers";
import { navigate } from "@/lib/router";

type Phase = "idle" | "checking" | "proving" | "submitting" | "done" | "failed";
const STEPS: { phase: Phase; label: string }[] = [
  { phase: "checking", label: "Checking your credential" },
  { phase: "proving", label: "Building the proof on your side" },
  { phase: "submitting", label: "Sending the proof to Midnight" },
  { phase: "done", label: "Done" },
];
const ORDER: Phase[] = ["checking", "proving", "submitting", "done"];

/**
 * Every message down the error's cause chain. Midnight.js redacts the top
 * message of a prove or submit failure and keeps the provider's own reason on
 * `cause`; wallet errors may be plain objects with a `_tag`, `reason` or `message`.
 */
function causeChain(err: unknown): string {
  const lines: string[] = [];
  let e: unknown = err;
  for (let depth = 0; e !== undefined && e !== null && depth < 8; depth++) {
    if (e instanceof Error) {
      lines.push(`${e.name}: ${e.message}`);
    } else if (typeof e === "object") {
      const o = e as Record<string, unknown>;
      const parts = ["_tag", "type", "code", "reason", "message"].filter((k) => o[k] !== undefined).map((k) => `${k}=${String(o[k])}`);
      lines.push(parts.length ? parts.join(" ") : JSON.stringify(o, (_k, v) => (typeof v === "bigint" ? v.toString() : v)).slice(0, 500));
    } else {
      lines.push(String(e));
    }
    e = (e as { cause?: unknown }).cause;
  }
  const NL = String.fromCharCode(10);
  return lines.map((l, i) => `${"  ".repeat(i)}${i ? "cause: " : ""}${l}`).join(NL);
}

/** Turns the circuit's assert messages into the holder's language. */
function explain(err: unknown): string {
  const m = errorMessage(err, "The proof failed");
  const map: [string, string][] = [
    ["Credential already used on this site this hour", "You already verified with this credential at this shop in the last hour."],
    ["Untrusted issuer", "Your credential's issuer isn't on Helikia's trust list."],
    ["Bad issuer signature", "The issuer's signature on this credential doesn't check out. Was the file changed?"],
    ["Item not signed by issuer", "The age item in this file isn't the one the issuer signed. Was the file changed?"],
    ["Not an over-18 item", "This credential doesn't say you're 18 or over."],
    ["Session already used", "This checkout session was already used. Go back to the shop and start again."],
    ["Unknown site", "This shop isn't registered with Helikia."],
  ];
  for (const [needle, text] of map) if (m.includes(needle)) return text;
  return m;
}

export function WalletPage({ net }: { net: Net }) {
  const { status, networkId } = useWallet();
  const { providers, error: providersError, proving } = useMidnightProviders();
  const dust = useDustBalance();

  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const siteHex = params.get("site");
  const sessionHex = params.get("session");
  const walletNet = (networkId as Net | null) ?? net;
  // The network the shop is on (it sends ?net=). A wallet on another network
  // would prove against the wrong chain.
  const shopNet = params.get("net") as Net | null;
  const wrongNetwork = status === "connected" && shopNet !== null && networkId !== null && networkId !== shopNet;

  // With the proof relay selected, check it answers before the holder clicks.
  const relayUrl = (proving.relayUrl || DEFAULT_RELAY_URL).replace(/\/+$/, "");
  const [relayUp, setRelayUp] = useState<boolean | null>(null);
  useEffect(() => {
    if (proving.mode !== "relay") return setRelayUp(null);
    let stop = false;
    fetch(`${relayUrl}/health`, { signal: AbortSignal.timeout(4000) })
      .then((r) => !stop && setRelayUp(r.ok))
      .catch(() => !stop && setRelayUp(false));
    return () => {
      stop = true;
    };
  }, [proving.mode, relayUrl]);
  const [dragging, setDragging] = useState(false);
  const address = params.get("contract") || initialContract(walletNet);

  const [cred, setCred] = useState<ImportedCredential | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [siteLabel, setSiteLabel] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [problem, setProblem] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [txId, setTxId] = useState<string | null>(null);
  const contractRef = useRef<{ key: HelikiaProviders; contract: HelikiaContract } | null>(null);
  const phaseRef = useRef<(p: Phase) => void>(setPhase);
  phaseRef.current = setPhase;

  useEffect(() => {
    if (!siteHex) return;
    void siteIdOf(DEMO_SITE_NAME).then((d) =>
      setSiteLabel(toHex(d) === siteHex.toLowerCase() ? DEMO_SITE_LABEL : `Site ${shortHex(siteHex)}`),
    );
  }, [siteHex]);

  // Seconds counter while working: proving takes about a minute.
  useEffect(() => {
    if (phase !== "proving" && phase !== "submitting") return;
    const t0 = Date.now() - elapsed * 1000;
    const id = window.setInterval(() => setElapsed(Math.floor((Date.now() - t0) / 1000)), 500);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  async function onFile(file: File | undefined) {
    setImportError(null);
    if (!file) return;
    try {
      setCred(parseCredentialFile(JSON.parse(await file.text())));
    } catch (e) {
      setImportError(e instanceof Error ? e.message : String(e));
    }
  }

  /**
   * The providers with the proof step instrumented, so the page can say when
   * proving ends and submitting starts. The contract handle is joined with
   * these, and rebuilt if the wallet's providers change.
   */
  async function contractFor(p: HelikiaProviders): Promise<HelikiaContract> {
    if (contractRef.current?.key === p) return contractRef.current.contract;
    const inner = p.proofProvider;
    const wrapped: HelikiaProviders = {
      ...p,
      proofProvider: {
        supportedEras: inner.supportedEras,
        proveTx: async (...a: Parameters<typeof inner.proveTx>) => {
          phaseRef.current("proving");
          const out = await inner.proveTx(...a);
          phaseRef.current("submitting");
          return out;
        },
      } as typeof inner,
    };
    const contract = await joinHelikia(wrapped, address, () => createInitialPrivateState());
    contractRef.current = { key: p, contract };
    return contract;
  }

  async function prove() {
    if (!providers || !cred || !siteHex || !sessionHex) return;
    setProblem(null);
    setDetail(null);
    setTxId(null);
    setElapsed(0);
    setPhase("checking");
    try {
      const site = fromHex(siteHex);
      const session = fromHex(sessionHex);
      let epoch = epochOf(await chainNow(indexerFor(walletNet).http));
      const pre = await precheckPass(await readLedger(providers, address), cred, site, session, epoch);
      if (pre) throw new Error(pre);
      const contract = await contractFor(providers);
      let tx;
      try {
        tx = await provePassWith(providers, contract, address, cred.credential, site, session, epoch);
      } catch (e) {
        // The hour turned between reading the clock and the block: retry once.
        if (!errorMessage(e, "").includes("Epoch is over")) throw e;
        epoch = epochOf(await chainNow(indexerFor(walletNet).http));
        setPhase("checking");
        tx = await provePassWith(providers, contract, address, cred.credential, site, session, epoch);
      }
      setTxId(tx.public.txId);
      setPhase("done");
    } catch (e) {
      setProblem(explain(e));
      setDetail(causeChain(e));
      setPhase("failed");
    }
  }

  const asking = Boolean(siteHex && sessionHex);
  const working = phase === "checking" || phase === "proving" || phase === "submitting";

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-2">
        <h2 className="text-2xl font-bold tracking-tight">Your Helikia wallet</h2>
        <p className="max-w-prose text-muted-foreground">
          Your credential stays in this browser tab. A site gets a proof that you're 18 or over, never the
          credential itself.
        </p>
      </section>

      {import.meta.env.VITE_HOSTED_DEMO && (
        <section className="rounded-lg border border-border bg-secondary p-5 text-sm">
          <p className="font-semibold">Proving isn't available on this hosted demo</p>
          <p className="mt-1 max-w-prose text-muted-foreground">
            A proof needs a Midnight wallet holding DUST on Preprod and a proof server near your browser (Helikia's
            proof relay). This site has neither, so the shop and the checker run live here, and the full proving flow
            is in the demo video. To prove yourself, run the app locally: see the README.
          </p>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-semibold">Midnight wallet</h3>
          <WalletWidget />
        </div>
        {status !== "connected" && (
          <p className="text-sm text-muted-foreground">
            Pick the network your wallet is set to, then connect. It pays the small fee in DUST.
          </p>
        )}
        {providersError && <p className="text-sm text-destructive">{providersError}</p>}
        {status === "connected" && dust && dust.balance === 0n && (
          <NoDustWarning cap={dust.cap} networkId={networkId} />
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="text-lg font-semibold">Credential</h3>
        {cred ? (
          <CredentialCard
            cred={cred}
            onRemove={() => {
              setCred(null);
              setPhase("idle");
            }}
          />
        ) : (
          <label
            className={
              dragging
                ? "flex cursor-pointer flex-col gap-2 rounded-lg border-2 border-dashed border-pass bg-pass-soft px-5 py-8 text-center"
                : "flex cursor-pointer flex-col gap-2 rounded-lg border border-dashed border-border bg-card px-5 py-8 text-center hover:bg-secondary"
            }
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void onFile(e.dataTransfer.files?.[0]);
            }}
          >
            <span className="font-semibold">Import a test credential</span>
            <span className="text-sm text-muted-foreground">
              Drop a creds/*.json file here, or click to choose one. It isn’t uploaded anywhere.
            </span>
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(e) => void onFile(e.target.files?.[0])}
            />
          </label>
        )}
        {importError && <p className="text-sm text-destructive">{importError}</p>}
      </section>

      {asking ? (
        <section aria-live="polite" className="flex flex-col gap-4 rounded-lg border-2 border-foreground bg-card p-5">
          <div>
            <h3 className="text-lg font-semibold">{siteLabel ?? "A site"} asks: are you 18 or over?</h3>
            <p className="mt-1 max-w-prose text-sm text-muted-foreground">
              It will learn yes or no. Not your name, your birth date, your document, or who issued it.
            </p>
          </div>

          {phase === "idle" || phase === "failed" ? (
            <div>
              <Button
                disabled={!cred || !cred.over18 || !providers || !address || wrongNetwork || relayUp === false}
                onClick={() => void prove()}
              >
                Prove I'm 18 or over
              </Button>
              {!cred && <p className="mt-2 text-sm text-muted-foreground">Import a credential first.</p>}
              {cred && !providers && <p className="mt-2 text-sm text-muted-foreground">Connect your wallet first.</p>}
              {wrongNetwork && (
                <p className="mt-2 text-sm text-destructive">
                  Your wallet is on {NET_LABEL[networkId as Net] ?? networkId}, but this shop is on{" "}
                  {NET_LABEL[shopNet]}. Switch your wallet’s network (and the picker above) to {NET_LABEL[shopNet]}, then
                  connect again.
                </p>
              )}
              {relayUp === false && (
                <p className="mt-2 text-sm text-destructive">
                  The proof relay isn’t answering at <span className="font-mono">{relayUrl}</span>. Start it next to a
                  proof server (<span className="font-mono">npm run proof:relay</span>), or pick another option under
                  Proof settings below.
                </p>
              )}
              {!address && (
                <p className="mt-2 text-sm text-destructive">No Helikia contract is configured for this network.</p>
              )}
            </div>
          ) : (
            <ol className="flex flex-col gap-2">
              {STEPS.map((s) => {
                const at = ORDER.indexOf(phase);
                const me = ORDER.indexOf(s.phase);
                const state = me < at || phase === "done" ? "done" : me === at ? "now" : "todo";
                return (
                  <li key={s.phase} className="flex items-center gap-3 text-sm">
                    <span
                      className={
                        state === "done"
                          ? "h-2.5 w-2.5 rounded-full bg-pass"
                          : state === "now"
                            ? "h-2.5 w-2.5 animate-pulse rounded-full bg-foreground"
                            : "h-2.5 w-2.5 rounded-full border border-border"
                      }
                      aria-hidden
                    />
                    <span className={state === "todo" ? "text-muted-foreground" : ""}>
                      {s.label}
                      {state === "now" && (s.phase === "proving" || s.phase === "submitting") && ` (${elapsed}s)`}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}

          {phase === "done" && (
            <div className="rounded-md bg-pass-soft p-4 text-sm text-pass">
              <p className="font-semibold">{siteLabel ?? "The site"} now knows you're 18 or over.</p>
              <p className="mt-1">
                Checkout unlocks in the shop within a few seconds.{" "}
                <a
                  href="/shop"
                  className="font-semibold underline underline-offset-4"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(`/shop?${new URLSearchParams({ net: walletNet, contract: address }).toString()}`);
                  }}
                >
                  Back to the shop
                </a>
              </p>
              {txId && <p className="mt-2 break-all font-mono text-xs">tx {txId}</p>}
            </div>
          )}
          {problem && <p className="text-sm text-destructive">{problem}</p>}
          {detail && (
            <details className="text-xs text-muted-foreground">
              <summary className="cursor-pointer">Technical details</summary>
              <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-sm bg-secondary p-3 font-mono">
                {detail}
              </pre>
            </details>
          )}
          {working && (
            <p className="text-xs text-muted-foreground">Keep this tab open until it's done.</p>
          )}
        </section>
      ) : (
        <section className="rounded-lg border border-border bg-card p-5 text-sm text-muted-foreground">
          No site is asking right now. Start from a shop's "Verify age with Helikia" button.
        </section>
      )}

      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">Proof settings</summary>
        <div className="mt-3">
          <ProvingSettings />
        </div>
      </details>
    </div>
  );
}
