// This file is part of example-helikia.
// SPDX-License-Identifier: Apache-2.0
//
// The Helikia admin CLI.
//
//   npm run admin -- <command> [options]        (MIDNIGHT_NETWORK=local|preview|preprod)
//
//   keygen [--force]                     make .helikia/admin.json (the deploy also makes it on first use)
//   add-issuer [--pub issuer/ds.pub.json]  put a Document Signer key on the trust list
//   register-site [--name helikia-demo-wine-shop]   register a merchant site
//   status [--session <hex>]             public state: issuers, sites, passes (and one session)
//
// Options: --contract <address> (default: deployments/<network>.json),
// --wallet <ROLE> (the wallet that pays fees; default ALICE).
// The admin secret is the circuit's private state for one call only; it is
// never written anywhere but .helikia/admin.json.

import fs from 'node:fs';
import { parseArgs } from 'node:util';
import { fromHex, toHex } from '@midnight-ntwrk/midnight-js-utils';
import { pureCircuits } from '../contract/index.js';
import { createHelikiaPrivateState } from '../contract/witnesses.js';
import { createAdminKeys, readAdminKeys } from '../src/keys.js';
import { DEMO_SITE_NAME, siteIdOf } from '../src/ids.js';
import { call, contractAddress, die, readLedger, withSession } from '../src/session.js';

const { values: opts, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    contract: { type: 'string' },
    wallet: { type: 'string', default: 'ALICE' },
    pub: { type: 'string', default: 'issuer/ds.pub.json' },
    name: { type: 'string', default: DEMO_SITE_NAME },
    session: { type: 'string' },
    force: { type: 'boolean', default: false },
  },
});

const admin = () => createHelikiaPrivateState({ adminSecret: readAdminKeys().secretKey });

const commands: Record<string, () => Promise<void>> = {
  async keygen() {
    const { keys, file } = createAdminKeys(opts.force);
    console.log(`✔ Wrote ${file}. Back it up: without it you can't add issuers or sites.`);
    console.log(`  adminPk = ${toHex(pureCircuits.adminKey(keys.secretKey))}`);
  },

  async 'add-issuer'() {
    const pub = JSON.parse(fs.readFileSync(opts.pub!, 'utf8')) as { x: string; y: string };
    const point = { x: BigInt(`0x${pub.x}`), y: BigInt(`0x${pub.y}`), identity: false };
    const leaf = pureCircuits.issuerLeaf(point);
    const address = contractAddress(opts.contract);
    const before = await readLedger(address);
    if (before.issuers.findPathForLeaf(leaf) !== undefined) return void console.log('That issuer is already trusted.');
    await withSession(opts.wallet!, (s) => call(s, address, admin(), 'addIssuer', [point]));
    console.log(`✔ Trusted issuers: ${(await readLedger(address)).issuerCount} (leaf ${toHex(leaf)})`);
  },

  async 'register-site'() {
    const id = siteIdOf(opts.name!);
    const address = contractAddress(opts.contract);
    if ((await readLedger(address)).sites.member(id)) return void console.log(`${opts.name} is already registered (${toHex(id)}).`);
    await withSession(opts.wallet!, (s) => call(s, address, admin(), 'registerSite', [id]));
    console.log(`✔ Registered ${opts.name}: siteId ${toHex(id)}`);
  },

  async status() {
    const address = contractAddress(opts.contract);
    const l = await readLedger(address);
    console.log(`Contract:         ${address}`);
    console.log(`Trusted issuers:  ${l.issuerCount}`);
    console.log(`Sites:            ${l.sites.size()}`);
    for (const [id] of l.sites) console.log(`  site:           ${toHex(id)}${toHex(id) === toHex(siteIdOf(DEMO_SITE_NAME)) ? ` (${DEMO_SITE_NAME})` : ''}`);
    console.log(`Passes:           ${l.passes}`);
    console.log(`Sessions:         ${l.sessions.size()}`);
    if (opts.session) {
      const s = fromHex(opts.session);
      console.log(`  ${opts.session}: ${l.sessions.member(s) ? `passed for site ${toHex(l.sessions.lookup(s))}` : 'no pass'}`);
    }
  },
};

const cmd = positionals[0] ? commands[positionals[0]] : undefined;
if (!cmd) {
  console.log(`Commands: ${Object.keys(commands).join(', ')}. See the header of scripts/admin.ts.`);
  process.exit(positionals[0] ? 1 : 0);
}
try {
  await cmd();
  process.exit(0);
} catch (err) {
  die(err instanceof Error ? err.message : String(err));
}
