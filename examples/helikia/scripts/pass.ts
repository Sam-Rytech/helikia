// This file is part of example-helikia.
// SPDX-License-Identifier: Apache-2.0
//
// Headless holder: prove "over 18" for a site from a test credential file.
// For testing and as a backup demo when the browser wallet misbehaves.
//
//   npm run pass -- --cred creds/alice.json [--site helikia-demo-wine-shop] [--session <hex>]
//                   [--contract <address>] [--wallet <ROLE>]   (MIDNIGHT_NETWORK=local|preview|preprod)
//
// The credential is checked off chain first, then each provePass guard is
// pre-checked against public state, so a doomed proof isn't paid for. The
// credential becomes the circuit's private state for this one call and is
// never sent anywhere: only the proof, site, session, epoch and nullifier are.
// The epoch is the current hour by the chain's clock; if the hour turns before
// the block lands (`Epoch is over`), it retries once with the new epoch.

import fs from 'node:fs';
import { randomBytes } from 'node:crypto';
import { inspect, parseArgs } from 'node:util';
import { sha256 } from '@noble/hashes/sha2.js';
import { fromHex, toHex } from '@midnight-ntwrk/midnight-js-utils';
import { pureCircuits } from '../contract/index.js';
import { createHelikiaPrivateState } from '../contract/witnesses.js';
import { parseCredential, verifyCredential } from '../issuer/credential.js';
import { DEMO_SITE_NAME, epochOf, siteIdOf } from '../src/ids.js';
import { call, chainNow, contractAddress, die, readLedger, withSession } from '../src/session.js';

const { values: opts } = parseArgs({
  options: {
    cred: { type: 'string' },
    site: { type: 'string', default: DEMO_SITE_NAME },
    session: { type: 'string' },
    contract: { type: 'string' },
    wallet: { type: 'string', default: 'ALICE' },
  },
});

try {
  if (!opts.cred) die('--cred <creds/name.json> is required');
  const json = JSON.parse(fs.readFileSync(opts.cred!, 'utf8')) as unknown;
  const checked = verifyCredential(json, { now: new Date() });
  if (!checked.ok) die(`Credential rejected off chain: ${checked.reason}`);
  const cred = parseCredential(json);

  const address = contractAddress(opts.contract);
  const site = siteIdOf(opts.site!);
  const session = opts.session ? fromHex(opts.session) : new Uint8Array(randomBytes(32));
  if (session.length !== 32) die('--session must be 32 bytes of hex');

  const l = await readLedger(address);
  if (!l.sites.member(site)) die(`Unknown site: ${opts.site} is not registered (npm run admin -- register-site --name ${opts.site})`);
  if (l.sessions.member(session)) die('Session already used');
  const leaf = pureCircuits.issuerLeaf({ x: cred.issuerPub.x, y: cred.issuerPub.y, identity: false });
  if (l.issuers.findPathForLeaf(leaf) === undefined) die('Untrusted issuer: this credential’s issuer is not on the trust list');
  const h = sha256(cred.sigStructure);
  let epoch = epochOf(await chainNow());
  if (l.nullifiers.member(pureCircuits.nullifierOf(h, site, epoch)))
    die('Credential already used on this site this hour: wait for the next hour or use another credential');

  console.log(`  ${cred.displayName} → ${opts.site} (epoch ${epoch}, session ${toHex(session)})`);
  const holder = createHelikiaPrivateState({ credential: cred });
  const result = await withSession(opts.wallet!, async (s) => {
    try {
      return await call(s, address, holder, 'provePass', [site, session, epoch]);
    } catch (e) {
      if (!String(e).includes('Epoch is over')) throw e;
      epoch = epochOf(await chainNow());
      console.log(`  The hour turned; retrying with epoch ${epoch}`);
      return await call(s, address, holder, 'provePass', [site, session, epoch]);
    }
  });

  const after = await readLedger(address);
  if (!after.sessions.member(session) || toHex(after.sessions.lookup(session)) !== toHex(site))
    die('The transaction landed but the session is not in public state yet; check `npm run admin -- status`');
  console.log(`✔ Over 18 proved for ${opts.site}. The site learned yes, and nothing else.`);
  console.log(`  session ${toHex(session)}`);
  console.log(`  tx      ${result.txId}`);
  console.log(`  proof   ${result.proofSeconds.toFixed(1)}s (total ${result.totalSeconds.toFixed(1)}s); passes on contract: ${after.passes}`);
  process.exit(0);
} catch (err) {
  // DEBUG_ERR=1 prints the whole cause chain (midnight-js redacts the top message).
  if (process.env['DEBUG_ERR']) console.error(inspect(err, { depth: 8 }));
  die(err instanceof Error ? err.message : String(err));
}
