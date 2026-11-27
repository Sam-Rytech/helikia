// This file is part of example-helikia.
// SPDX-License-Identifier: Apache-2.0
//
// Proof relay client: a ProofProvider that proves through scripts/proof-relay.ts
// instead of talking to a proof server directly.
//
// Why: httpClientProofProvider sends each circuit's proving key with every
// request. Helikia's provePass key is 235 MB, so a browser far from its proof
// server (a home connection to a Codespace) spends ~35 minutes uploading it
// and hits the client's 5-minute timeout. The relay runs next to the proof
// server and already has the keys on disk, so the browser sends only the
// small per-proof inputs (preimage, key location, binding input) and the
// relay attaches the key material, exactly as httpClientProvingProvider would.
//
// Privacy: like any prover, the relay sees the proof's private inputs. Run it
// only where you would run your own proof server.
//
// Browser-safe: fetch only, no node:* imports.
import { CostModel, Transaction, parseCheckResult } from '@midnight-ntwrk/midnight-js-protocol/v9';
import { createProofProviderFromHandlers, type ProofProvider } from '@midnight-ntwrk/midnight-js-types';

const NO_BINDING = 0xffffffff;

/** [u32 keyLocation length][keyLocation utf-8][u32 binding length | 0xffffffff][binding][preimage] */
function envelope(preimage: Uint8Array, keyLocation: string, binding?: Uint8Array): Uint8Array {
  const loc = new TextEncoder().encode(keyLocation);
  const out = new Uint8Array(4 + loc.length + 4 + (binding?.length ?? 0) + preimage.length);
  const view = new DataView(out.buffer);
  let o = 0;
  view.setUint32(o, loc.length);
  o += 4;
  out.set(loc, o);
  o += loc.length;
  view.setUint32(o, binding ? binding.length : NO_BINDING);
  o += 4;
  if (binding) {
    out.set(binding, o);
    o += binding.length;
  }
  out.set(preimage, o);
  return out;
}

export function decodeEnvelope(body: Uint8Array): { keyLocation: string; binding?: Uint8Array; preimage: Uint8Array } {
  const view = new DataView(body.buffer, body.byteOffset, body.byteLength);
  let o = 0;
  const locLen = view.getUint32(o);
  o += 4;
  const keyLocation = new TextDecoder().decode(body.subarray(o, o + locLen));
  o += locLen;
  const bindLen = view.getUint32(o);
  o += 4;
  let binding: Uint8Array | undefined;
  if (bindLen !== NO_BINDING) {
    binding = body.slice(o, o + bindLen);
    o += bindLen;
  }
  return { keyLocation, ...(binding ? { binding } : {}), preimage: body.slice(o) };
}

async function post(url: string, body: Uint8Array, timeoutMs: number): Promise<Uint8Array> {
  const res = await fetch(url, {
    method: 'POST',
    body: body as unknown as BodyInit,
    headers: { 'Content-Type': 'application/octet-stream' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Proof relay ${url} answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return new Uint8Array(await res.arrayBuffer());
}

/** A ProofProvider that proves through the relay at `relayUrl` (e.g. http://127.0.0.1:6301). */
export function relayProofProvider(relayUrl: string, timeoutMs = 10 * 60_000): ProofProvider {
  const base = relayUrl.replace(/\/+$/, '');
  const provingProvider = {
    async check(serializedPreimage: Uint8Array, keyLocation: string) {
      return parseCheckResult(await post(`${base}/check`, envelope(serializedPreimage, keyLocation), timeoutMs));
    },
    async prove(serializedPreimage: Uint8Array, keyLocation: string, overwriteBindingInput?: Uint8Array) {
      return post(`${base}/prove`, envelope(serializedPreimage, keyLocation, overwriteBindingInput), timeoutMs);
    },
    // The relay holds the key material; the browser never needs it.
    async lookupKey() {
      return undefined;
    },
  };
  return createProofProviderFromHandlers({
    v9: (tx, _config) =>
      tx
        .deserialize({ v9: Transaction })
        .prove(provingProvider as unknown as Parameters<Transaction['prove']>[0], CostModel.initialCostModel()),
  } as unknown as Parameters<typeof createProofProviderFromHandlers>[0]);
}
