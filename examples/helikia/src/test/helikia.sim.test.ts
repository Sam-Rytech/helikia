// This file is part of example-helikia.
// Copyright (C) Midnight Foundation
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// You may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
// https://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

// In-memory tests: the compiled contract runs with compact-runtime, with no
// network and no proofs. `npm run compile:fast && npm run test:sim` runs them in
// seconds; put contract logic, every guard and the privacy invariants here,
// and keep the devnet suite (helikia.test.ts) for the end-to-end flow.
// `npm run new:example -- helikia --derive` (repo root) fills the @generated-stub
// regions from the compiled contract; once you edit a region it is left alone.
//
// Credentials are issued in memory by the real test issuer (issuer/), so these
// are the same bytes a creds/*.json file carries. Every guard in provePass,
// addIssuer and registerSite has a test asserting its exact message
// (BUILD.md section 7, tests 1-13).

import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, randomBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import { describe, expect, it } from 'vitest';
import { Sim, assertNotInPublicState, expectRejects } from './sim.js';
import { Contract, ledger, pureCircuits } from '../../contract/managed/helikia/contract/index.js';
// @generated-stub begin coin-imports sha=e3b0c44298fc
// @generated-stub end coin-imports
import {
  type HelikiaPrivateState,
  type Witnesses,
  createHelikiaPrivateState,
  witnesses,
} from '../../contract/witnesses.js';
import {
  type CredentialFile,
  type IssuerKey,
  issueCredential,
  newIssuerKey,
  parseCredential,
} from '../../issuer/credential.js';
import { ITEM_TAIL_HASH } from '../../issuer/template.js';

// The deployer's coin public key (hex). The constructor runs as this key, and
// so does every call until sim.as(otherKey): a constructor that records its
// caller as the owner records this.
const DEPLOYER_COIN_PK = '01'.repeat(32);

const ADMIN_SECRET = randomBytes(32);
const adminState = (): HelikiaPrivateState => createHelikiaPrivateState({ adminSecret: ADMIN_SECRET });

const deploy = (contract: Contract<HelikiaPrivateState> = new Contract(witnesses)) =>
  Sim.deploy({
    contract,
    ledger,
    coinPublicKey: DEPLOYER_COIN_PK,
    // @generated-stub begin private-state sha=edited
    privateState: adminState(),
    // @generated-stub end private-state
    // @generated-stub begin constructor-args sha=edited
    args: [ITEM_TAIL_HASH],
    // @generated-stub end constructor-args
  });

// Everything above is generated boilerplate. Your tests begin here.

// A fixed block time, so the epoch is deterministic: 2026-11-26T12:30:00Z.
const NOW = Date.UTC(2026, 10, 26, 12, 30, 0) / 1000;
const EPOCH = BigInt(Math.floor(NOW / 3600));

const siteId = (name: string) => sha256(utf8ToBytes(`helikia:site:${name}`));
const SHOP = siteId('helikia-demo-wine-shop');
const BAR = siteId('helikia-demo-bar');
const session = () => randomBytes(32);

const ISSUER = newIssuerKey();
const ROGUE = newIssuerKey();
const point = (k: IssuerKey) => ({
  x: BigInt(`0x${bytesToHex(k.x)}`),
  y: BigInt(`0x${bytesToHex(k.y)}`),
  identity: false,
});

const issue = (opts: { key?: IssuerKey; ageOver18?: boolean } = {}): CredentialFile =>
  issueCredential({
    issuer: opts.key ?? ISSUER,
    person: { familyName: 'Testperson', givenName: 'Alice', birthDate: '1995-03-14' },
    displayName: 'Alice (test)',
    ...(opts.ageOver18 === undefined ? {} : { ageOver18: opts.ageOver18 }),
  });
const holder = (c: CredentialFile): HelikiaPrivateState => createHelikiaPrivateState({ credential: parseCredential(c) });
const flip = (hex: string, i: number): string => {
  const b = hexToBytes(hex);
  b[i] = b[i]! ^ 0x01;
  return bytesToHex(b);
};

/** Deploy, add the trusted issuer, register SHOP and BAR; leaves the sim at NOW. */
async function setup(contract?: Contract<HelikiaPrivateState>) {
  const sim = await deploy(contract);
  sim.time = NOW;
  await sim.call('addIssuer', point(ISSUER));
  await sim.call('registerSite', SHOP);
  await sim.call('registerSite', BAR);
  return sim;
}

/** A contract whose issuerPath witness lies (the honest one refuses untrusted issuers itself). */
const withPath = (issuerPath: Witnesses<HelikiaPrivateState>['issuerPath']) =>
  new Contract<HelikiaPrivateState>({ ...witnesses, issuerPath });

describe('Helikia (in memory)', () => {
  it('deploys with the admin key and tail hash', async () => {
    const l = (await deploy()).ledger();
    expect(bytesToHex(l.adminPk)).toBe(bytesToHex(pureCircuits.adminKey(ADMIN_SECRET)));
    expect(bytesToHex(l.itemTailHash)).toBe(bytesToHex(ITEM_TAIL_HASH));
    expect(l.passes).toBe(0n);
  });

  // @generated-stub begin circuits sha=edited
  it('1. admin adds an issuer and a site; holder proves a pass', async () => {
    const sim = await setup();
    const cred = issue();
    const s1 = session();
    sim.privateState = holder(cred);
    const { ledger: l } = await sim.call('provePass', SHOP, s1, EPOCH);

    expect(l.issuerCount).toBe(1n);
    expect(l.sites.member(SHOP)).toBe(true);
    expect(l.passes).toBe(1n);
    expect(bytesToHex(l.sessions.lookup(s1))).toBe(bytesToHex(SHOP));
    const h = sha256(hexToBytes(cred.sigStructure));
    expect(l.nullifiers.member(pureCircuits.nullifierOf(h, SHOP, EPOCH))).toBe(true);
  });

  it('2. rejects a credential signed by a key not on the trust list', async () => {
    // The honest witness refuses before proving...
    const sim = await setup();
    sim.privateState = holder(issue({ key: ROGUE }));
    await expectRejects(() => sim.call('provePass', SHOP, session(), EPOCH), 'Issuer is not on the trust list');

    // ...and if the witness lies with a path for the rogue leaf, the circuit's root check refuses.
    const lying = await setup(withPath(({ privateState, ledger: lg }, leaf) => [privateState, lg.issuers.pathForLeaf(0n, leaf)]));
    lying.privateState = holder(issue({ key: ROGUE }));
    await expectRejects(() => lying.call('provePass', SHOP, session(), EPOCH), 'Untrusted issuer');
  });

  it('2b. rejects a Merkle path for a different (trusted) issuer', async () => {
    const trustedLeaf = pureCircuits.issuerLeaf(point(ISSUER));
    const sim = await setup(withPath(({ privateState, ledger: lg }) => [privateState, lg.issuers.findPathForLeaf(trustedLeaf)!]));
    sim.privateState = holder(issue({ key: ROGUE }));
    await expectRejects(() => sim.call('provePass', SHOP, session(), EPOCH), 'Path is not for this issuer');
  });

  it('3. rejects a tampered age item (one byte of its random salt)', async () => {
    const sim = await setup();
    const cred = issue();
    sim.privateState = holder({ ...cred, ageItem: flip(cred.ageItem, 30) });
    await expectRejects(() => sim.call('provePass', SHOP, session(), EPOCH), 'Item not signed by issuer');
  });

  it('4. rejects a correctly signed age_over_18 = false item', async () => {
    const sim = await setup();
    sim.privateState = holder(issue({ ageOver18: false }));
    await expectRejects(() => sim.call('provePass', SHOP, session(), EPOCH), 'Not an over-18 item');
  });

  it('5. rejects a Sig_structure altered outside the digest', async () => {
    const sim = await setup();
    const cred = issue();
    sim.privateState = holder({ ...cred, sigStructure: flip(cred.sigStructure, 20) });
    await expectRejects(() => sim.call('provePass', SHOP, session(), EPOCH), 'Bad issuer signature');
  });

  it("6. rejects another credential's signature", async () => {
    const sim = await setup();
    sim.privateState = holder({ ...issue(), signature: issue().signature });
    await expectRejects(() => sim.call('provePass', SHOP, session(), EPOCH), 'Bad issuer signature');
  });

  it('7. rejects the same credential on the same site in the same hour', async () => {
    const sim = await setup();
    sim.privateState = holder(issue());
    await sim.call('provePass', SHOP, session(), EPOCH);
    await expectRejects(
      () => sim.call('provePass', SHOP, session(), EPOCH),
      'Credential already used on this site this hour',
    );
  });

  it('8. accepts the same credential on a different site (different nullifier)', async () => {
    const sim = await setup();
    sim.privateState = holder(issue());
    await sim.call('provePass', SHOP, session(), EPOCH);
    const { ledger: l } = await sim.call('provePass', BAR, session(), EPOCH);
    expect(l.passes).toBe(2n);
    expect(l.nullifiers.size()).toBe(2n);
  });

  it('8b. accepts the same credential on the same site in the next hour', async () => {
    const sim = await setup();
    sim.privateState = holder(issue());
    await sim.call('provePass', SHOP, session(), EPOCH);
    sim.time = NOW + 3600;
    const { ledger: l } = await sim.call('provePass', SHOP, session(), EPOCH + 1n);
    expect(l.passes).toBe(2n);
  });

  it('9. rejects a session id that was already used', async () => {
    const sim = await setup();
    const s = session();
    sim.privateState = holder(issue());
    await sim.call('provePass', SHOP, s, EPOCH);
    sim.privateState = holder(issue());
    await expectRejects(() => sim.call('provePass', SHOP, s, EPOCH), 'Session already used');
  });

  it('10. rejects an unregistered site', async () => {
    const sim = await setup();
    sim.privateState = holder(issue());
    await expectRejects(() => sim.call('provePass', siteId('not-registered'), session(), EPOCH), 'Unknown site');
  });

  it('11. rejects addIssuer / registerSite without the admin secret', async () => {
    const sim = await setup();
    sim.privateState = createHelikiaPrivateState({ adminSecret: randomBytes(32) });
    await expectRejects(() => sim.call('addIssuer', point(ROGUE)), 'Only the admin can do this');
    await expectRejects(() => sim.call('registerSite', siteId('evil')), 'Only the admin can do this');
    sim.privateState = holder(issue());
    await expectRejects(() => sim.call('addIssuer', point(ROGUE)), 'No admin secret in private state');
  });

  it('12. rejects an epoch that has not started or is over', async () => {
    const sim = await setup();
    sim.privateState = holder(issue());
    await expectRejects(() => sim.call('provePass', SHOP, session(), EPOCH + 1n), 'Epoch has not started');
    await expectRejects(() => sim.call('provePass', SHOP, session(), EPOCH - 1n), 'Epoch is over');
  });

  it('pure circuits: nullifiers differ per site and per epoch; issuer leaves per key', () => {
    const h = randomBytes(32);
    const n = (s: Uint8Array, e: bigint) => bytesToHex(pureCircuits.nullifierOf(h, s, e));
    expect(n(SHOP, EPOCH)).toBe(n(SHOP, EPOCH));
    expect(n(SHOP, EPOCH)).not.toBe(n(BAR, EPOCH));
    expect(n(SHOP, EPOCH)).not.toBe(n(SHOP, EPOCH + 1n));
    expect(bytesToHex(pureCircuits.issuerLeaf(point(ISSUER)))).not.toBe(bytesToHex(pureCircuits.issuerLeaf(point(ROGUE))));
  });
  // @generated-stub end circuits

  // @generated-stub begin privacy sha=edited
  // SPEC.md → Privacy invariants: one entry per "never on chain" line.
  it('13. keeps the credential and the admin secret out of public state', async () => {
    const sim = await setup();
    const cred = issue();
    sim.privateState = holder(cred);
    await sim.call('provePass', SHOP, session(), EPOCH);
    const l = sim.ledger();
    expect(Object.keys(l).sort()).toEqual(['adminPk', 'issuerCount', 'issuers', 'itemTailHash', 'nullifiers', 'passes', 'sessions', 'sites']);
    const ageItem = hexToBytes(cred.ageItem);
    assertNotInPublicState(l, {
      sigStructure: hexToBytes(cred.sigStructure),
      credentialHash: sha256(hexToBytes(cred.sigStructure)),
      signatureR: hexToBytes(cred.signature.r),
      ageItem,
      ageItemRandom: ageItem.slice(24, 56),
      issuerX: hexToBytes(cred.issuerPub.x),
      issuerY: hexToBytes(cred.issuerPub.y),
      familyNameItem: hexToBytes(cred.otherItems['family_name']!),
      birthDateItem: hexToBytes(cred.otherItems['birth_date']!),
      adminSecret: ADMIN_SECRET,
    });
  });
  // @generated-stub end privacy
});
