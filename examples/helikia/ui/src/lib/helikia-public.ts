// Wallet-free access to Helikia's public state, for /shop and /verify.
//
// The merchant and the public checker never need a wallet: they read the
// contract's public ledger straight from the indexer. Which network, and which
// contract, come from (in order): the URL (?net=, ?contract=), the last choice
// in this browser, then the committed deployments/<network>.json.
import { indexerPublicDataProvider } from "@midnight-ntwrk/midnight-js-indexer-public-data-provider";
import { ledger, type Ledger } from "@/midnight/contract";
import { contractStateData } from "@/midnight/providers";
import { storage } from "@/lib/storage";

export type Net = "undeployed" | "preview" | "preprod";
export const NETS: Net[] = ["undeployed", "preview", "preprod"];
export const NET_LABEL: Record<Net, string> = { undeployed: "Local", preview: "Preview", preprod: "Preprod" };

/** The demo merchant (the /shop page) and its public site id. */
export const DEMO_SITE_NAME = "helikia-demo-wine-shop";
export const DEMO_SITE_LABEL = "Vinoteca (demo)";

// Preprod is served by Blockfrost, which needs a project id on every request.
// It is read at build time from VITE_BLOCKFROST_PROJECT_ID (examples/helikia/ui/.env.local,
// gitignored). Note that anything in a browser bundle is public.
const blockfrost = (url: string) => {
  const id = (import.meta.env.VITE_BLOCKFROST_PROJECT_ID as string | undefined)?.trim();
  return id ? `${url}${url.includes("?") ? "&" : "?"}project_id=${encodeURIComponent(id)}` : url;
};

export function indexerFor(net: Net): { http: string; ws: string } {
  switch (net) {
    case "undeployed":
      return { http: "http://127.0.0.1:8088/api/v4/graphql", ws: "ws://127.0.0.1:8088/api/v4/graphql/ws" };
    case "preview":
      return {
        http: "https://indexer.preview.midnight.network/api/v4/graphql",
        ws: "wss://indexer.preview.midnight.network/api/v4/graphql/ws",
      };
    case "preprod": {
      // The hosted demo reads Preprod through its own function
      // (VITE_PREPROD_INDEXER_PROXY, e.g. /api/preprod-indexer), which adds
      // the Blockfrost key on the server, so no key ships in the page. The
      // wallet-free pages only make HTTP queries; the WebSocket URL is unused.
      const proxy = (import.meta.env.VITE_PREPROD_INDEXER_PROXY as string | undefined)?.trim();
      if (proxy) return { http: new URL(proxy, window.location.origin).toString(), ws: "wss://invalid.local/unused" };
      return {
        http: blockfrost("https://midnight-preprod.blockfrost.io/api/v0"),
        ws: blockfrost("wss://midnight-preprod.blockfrost.io/api/v0/ws"),
      };
    }
  }
}

/** The contract addresses recorded by `npm run deploy` (deployments/<network>.json). */
const DEPLOYMENTS = import.meta.glob<{ contracts?: Record<string, { address?: string }> }>(
  "../../../deployments/*.json",
  { eager: true, import: "default" },
);
const deployFileNet: Record<string, Net> = { local: "undeployed", preview: "preview", preprod: "preprod" };

export function deployedAddress(net: Net): string | null {
  for (const [file, json] of Object.entries(DEPLOYMENTS)) {
    const name = file.split("/").pop()?.replace(/\.json$/, "") ?? "";
    if (deployFileNet[name] === net) return json.contracts?.["helikia"]?.address ?? null;
  }
  return null;
}

const NET_KEY = "helikia:net";
const contractKey = (net: Net) => `helikia:contract:${net}`;

export function initialNet(): Net {
  const q = new URLSearchParams(window.location.search).get("net");
  if (q && (NETS as string[]).includes(q)) return q as Net;
  const saved = storage.get(NET_KEY);
  if (saved && (NETS as string[]).includes(saved)) return saved as Net;
  return deployedAddress("preprod") ? "preprod" : "undeployed";
}
export const rememberNet = (net: Net) => storage.set(NET_KEY, net);

export function initialContract(net: Net): string {
  const q = new URLSearchParams(window.location.search).get("contract");
  return q ?? storage.get(contractKey(net)) ?? deployedAddress(net) ?? "";
}
export const rememberContract = (net: Net, address: string) => storage.set(contractKey(net), address);

/** Reads and decodes the contract's public ledger. Throws a readable error if it isn't there. */
export async function readPublicLedger(net: Net, address: string): Promise<Ledger> {
  if (!/^[0-9a-f]{64}$/i.test(address.trim())) throw new Error("A contract address is 64 hex characters.");
  const { http, ws } = indexerFor(net);
  const pdp = indexerPublicDataProvider(
    http,
    ws,
    window.WebSocket as unknown as Parameters<typeof indexerPublicDataProvider>[2],
  );
  const read = await pdp.queryContractState(address.trim());
  if (read === null) throw new Error(`No Helikia contract at that address on ${NET_LABEL[net]}.`);
  return ledger(contractStateData(read));
}

/** The latest block's time in Unix seconds (the clock provePass's epoch check uses). */
export async function chainNow(indexerHttp: string): Promise<number> {
  try {
    const res = await fetch(indexerHttp, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: "{ block { timestamp } }" }),
    });
    const ts = ((await res.json()) as { data?: { block?: { timestamp?: unknown } } }).data?.block?.timestamp;
    if (typeof ts === "number") return Math.floor(ts / 1000);
  } catch {
    // fall back to this machine's clock
  }
  return Math.floor(Date.now() / 1000);
}

export const epochOf = (unixSeconds: number): bigint => BigInt(Math.floor(unixSeconds / 3600));

// ---- bytes ----

export const toHex = (b: Uint8Array): string => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
export function fromHex(h: string): Uint8Array {
  const s = h.trim().replace(/^0x/, "");
  if (!/^([0-9a-f]{2})*$/i.test(s)) throw new Error("Not hex");
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.slice(2 * i, 2 * i + 2), 16);
  return out;
}
export const shortHex = (h: string) => (h.length > 16 ? `${h.slice(0, 8)}…${h.slice(-6)}` : h);

/** siteId = SHA-256("helikia:site:" + name), as scripts/admin.ts registers it. */
export async function siteIdOf(name: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`helikia:site:${name}`));
  return new Uint8Array(digest);
}

export const randomSession = (): Uint8Array => crypto.getRandomValues(new Uint8Array(32));
