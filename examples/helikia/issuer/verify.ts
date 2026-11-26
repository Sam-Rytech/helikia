// Off-chain verifier CLI (gate G2). Node only; the checks live in credential.ts.
//   npm run verify:cred -- creds/alice.json [creds/bob.json ...]
// Trusts only issuer/ds.pub.json. Exits 1 if any credential is rejected.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { verifyCredential } from './credential.js';

const trusted = [JSON.parse(readFileSync(resolve('issuer/ds.pub.json'), 'utf8')) as { x: string; y: string }];
const files = process.argv.slice(2).filter((a) => a !== '--');
if (files.length === 0) throw new Error('usage: npm run verify:cred -- <cred.json>...');

let bad = 0;
for (const f of files) {
  const r = verifyCredential(JSON.parse(readFileSync(resolve(f), 'utf8')), { trusted, now: new Date() });
  console.log(`${r.ok ? 'ACCEPT' : 'REJECT'}  ${f}${r.ok ? '' : `  (${r.reason})`}`);
  if (!r.ok) bad++;
}
process.exitCode = bad ? 1 : 0;
