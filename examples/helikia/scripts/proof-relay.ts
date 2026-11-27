// This file is part of example-helikia.
// SPDX-License-Identifier: Apache-2.0
//
// Proof relay: runs next to the proof server and attaches the proving keys
// from disk, so a browser far away sends only the small per-proof inputs.
// Client side: src/proof-relay.ts (relayProofProvider). Why it exists is
// explained there.
//
//   npm run proof:relay        # listens on :6301, proof server at :6300
//   PROOF_RELAY_PORT=6301 MIDNIGHT_PROOF_SERVER=http://127.0.0.1:6300
//
// It builds exactly the payloads httpClientProvingProvider builds
// (createCheckPayload / createProvingPayload with the circuit's key material,
// none for protocol builtins, which the proof server supplies itself).
// Privacy: it sees the proofs' private inputs, as any prover does.

import http from 'node:http';
import { createCheckPayload, createProvingPayload } from '@midnight-ntwrk/midnight-js-protocol/v9';
import { NodeZkConfigProvider } from '@midnight-ntwrk/midnight-js-node-zk-config-provider';
import { ZKConfigRegistry, zkConfigToProvingKeyMaterial } from '@midnight-ntwrk/midnight-js-types';
import { zkConfigPath } from '../contract/index.js';
import { decodeEnvelope } from '../src/proof-relay.js';

const port = Number(process.env['PROOF_RELAY_PORT'] ?? 6301);
const proofServer = (process.env['MIDNIGHT_PROOF_SERVER'] ?? 'http://127.0.0.1:6300').replace(/\/+$/, '');
const zk = new NodeZkConfigProvider<string>(zkConfigPath);

// The same resolution httpClientProvingProvider uses: key locations arrive
// qualified ("contract:<address>/provePass?vk=<hash>"), which the registry maps
// to the circuit and checks against the verifier key; a bare name falls back
// to the flat provider; anything else is a protocol builtin.
const registry = new ZKConfigRegistry([zk]);
async function keyMaterial(keyLocation: string) {
  const resolved = await registry.resolveKeyLocation(keyLocation);
  if (resolved !== undefined) return zkConfigToProvingKeyMaterial(resolved);
  try {
    return zkConfigToProvingKeyMaterial(await zk.get(keyLocation));
  } catch {
    return undefined; // a protocol builtin: the proof server supplies it
  }
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type',
};

const readBody = (req: http.IncomingMessage) =>
  new Promise<Uint8Array>((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(new Uint8Array(Buffer.concat(chunks))));
    req.on('error', reject);
  });

http
  .createServer(async (req, res) => {
    if (req.method === 'OPTIONS') return void res.writeHead(204, cors).end();
    if (req.method === 'GET' && req.url === '/health') return void res.writeHead(200, cors).end('ok');
    const route = req.method === 'POST' ? req.url : undefined;
    if (route !== '/check' && route !== '/prove' && route !== '/lookup')
      return void res.writeHead(404, cors).end('not found');
    const t0 = Date.now();
    try {
      const { keyLocation, binding, preimage } = decodeEnvelope(await readBody(req));
      const km = await keyMaterial(keyLocation);
      // The ledger asks for key material before proving. It needs to know the
      // keys exist; the browser gets the small parts (verifier key and IR) and
      // never the prover key, which only the relay attaches to /prove.
      // Reply: [u32 verifierKey length][verifierKey][ir], or 404 for a builtin.
      if (route === '/lookup') {
        if (!km) return void res.writeHead(404, cors).end('builtin');
        const out = new Uint8Array(4 + km.verifierKey.length + km.ir.length);
        new DataView(out.buffer).setUint32(0, km.verifierKey.length);
        out.set(km.verifierKey, 4);
        out.set(km.ir, 4 + km.verifierKey.length);
        console.log(`${new Date().toISOString()} /lookup ${keyLocation} -> ${out.length} bytes`);
        return void res.writeHead(200, { ...cors, 'Content-Type': 'application/octet-stream' }).end(out);
      }
      const payload =
        route === '/check' ? createCheckPayload(preimage, km?.ir) : createProvingPayload(preimage, binding, km);
      const upstream = await fetch(`${proofServer}${route}`, {
        method: 'POST',
        body: payload as never,
        headers: { 'Content-Type': 'application/octet-stream' },
      });
      const out = new Uint8Array(await upstream.arrayBuffer());
      console.log(
        `${new Date().toISOString()} ${route} ${keyLocation} key=${km ? 'disk' : 'builtin'} -> ${upstream.status} in ${((Date.now() - t0) / 1000).toFixed(1)}s`,
      );
      res.writeHead(upstream.status, { ...cors, 'Content-Type': 'application/octet-stream' }).end(out);
    } catch (e) {
      const cause = e instanceof Error && e.cause ? ` (cause: ${e.cause instanceof Error ? `${e.cause.name}: ${e.cause.message}` : String(e.cause)})` : '';
      console.error(`${new Date().toISOString()} ${route} failed: ${e instanceof Error ? e.message : String(e)}${cause}`);
      res.writeHead(500, cors).end(e instanceof Error ? e.message : String(e));
    }
  })
  .listen(port, () => console.log(`proof relay on :${port} -> ${proofServer} (keys from ${zkConfigPath})`));
