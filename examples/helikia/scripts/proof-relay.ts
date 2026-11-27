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
import { Transaction, createCheckPayload } from '@midnight-ntwrk/midnight-js-protocol/v9';
import { makeDefaultSubmissionService } from '@midnightntwrk/wallet-sdk-capabilities/submission';
import { NodeZkConfigProvider } from '@midnight-ntwrk/midnight-js-node-zk-config-provider';
import { httpClientProvingProvider } from '@midnight-ntwrk/midnight-js-http-client-proof-provider';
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
// /prove goes through the library's own client (the path `npm run pass` uses), which
// sends the 235 MB request in a way the proof server accepts; Node's bare fetch got
// "other side closed" on it.
const prover = httpClientProvingProvider(proofServer, zk, { timeout: 15 * 60_000 });

// /submit: the node transactions go to (preprod: Blockfrost, as toolchain.json and src/config.ts use).
const bf = process.env['BLOCKFROST_PROJECT_ID']?.trim();
const nodeWs =
  process.env['MIDNIGHT_NODE_WS'] ??
  (bf ? `wss://rpc.midnight-preprod.blockfrost.io?project_id=${encodeURIComponent(bf)}` : undefined);
const submission = nodeWs ? makeDefaultSubmissionService({ relayURL: new URL(nodeWs) }) : undefined;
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
    if (route !== '/check' && route !== '/prove' && route !== '/lookup' && route !== '/submit')
      return void res.writeHead(404, cors).end('not found');
    const t0 = Date.now();
    if (route === '/submit') {
      // A balanced, signed, proven transaction from the browser's wallet,
      // submitted to a working node. It is exactly what goes on chain, so the
      // relay learns nothing a block explorer wouldn't.
      try {
        if (!submission) throw new Error('No node configured: set MIDNIGHT_NODE_WS or BLOCKFROST_PROJECT_ID');
        const bytes = await readBody(req);
        const tx = Transaction.deserialize('signature', 'proof', 'binding', bytes);
        const txId = tx.identifiers()[0] ?? '';
        await submission.submitTransaction(tx as never, 'InBlock');
        console.log(`${new Date().toISOString()} /submit ${txId} -> in block in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
        return void res.writeHead(200, { ...cors, 'Content-Type': 'text/plain' }).end(txId);
      } catch (e) {
        const msg = e instanceof Error ? `${e.message}${e.cause ? ` (cause: ${String((e.cause as Error).message ?? e.cause)})` : ''}` : String(e);
        console.error(`${new Date().toISOString()} /submit failed: ${msg}`);
        return void res.writeHead(502, cors).end(msg);
      }
    }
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
      if (route === '/prove') {
        const proof = await prover.prove(preimage, keyLocation, binding);
        console.log(`${new Date().toISOString()} /prove ${keyLocation} -> ok in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
        return void res.writeHead(200, { ...cors, 'Content-Type': 'application/octet-stream' }).end(proof);
      }
      const payload = createCheckPayload(preimage, km?.ir);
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
  .listen(port, () =>
    console.log(
      `proof relay on :${port} -> ${proofServer} (keys from ${zkConfigPath}); submit ${submission ? 'via ' + new URL(nodeWs!).host : 'disabled'}`,
    ),
  );
