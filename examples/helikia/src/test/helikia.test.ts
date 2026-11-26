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

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { WebSocket } from 'ws';
import {
  deployContract,
  submitCallTx,
  type DeployedContract,
} from '@midnight-ntwrk/midnight-js-contracts';
import type { ContractAddress } from '@midnight-ntwrk/midnight-js-protocol/v9/compact-runtime';
import { type EnvironmentConfiguration } from '@midnight-ntwrk/testkit-js';
import { MidnightWalletProvider, startWallet } from '../wallet.js';
import pino from 'pino';

import { getConfig } from '../config.js';
import { buildProviders, ledgerState, type HelikiaCircuits, type HelikiaProviders } from '../providers.js';
import { readFileSync } from 'node:fs';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, randomBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import { createHelikiaPrivateState, type HelikiaPrivateState } from '../../contract/witnesses.js';
import { parseCredential } from '../../issuer/credential.js';
import { ITEM_TAIL_HASH } from '../../issuer/template.js';
import {
  CompiledHelikiaContract,
  Contract,
  ledger,
  zkConfigPath,
  // @generated-stub begin contract-imports sha=e3b0c44298fc
  // @generated-stub end contract-imports
} from '../../contract/index.js';
// Shielded-coin helpers, imported here when a circuit takes a coin or a
// second contract mints them. See ./coins.ts.
// @generated-stub begin coin-imports sha=e3b0c44298fc
// @generated-stub end coin-imports

// Required for GraphQL subscriptions in Node.js
// @ts-expect-error WebSocket global assignment for apollo
globalThis.WebSocket = WebSocket;

const PRIVATE_STATE_ID = 'AliceHelikiaState';
// The holder's credential lives under its own private-state id, as it would in
// a separate wallet page; the admin secret never sits next to it.
const HOLDER_STATE_ID = 'HolderHelikiaState';
// A fresh admin secret per run (tests only; scripts/deploy.ts keeps a real one).
const ADMIN_SECRET = randomBytes(32);
const SHOP = sha256(utf8ToBytes('helikia:site:helikia-demo-wine-shop'));
// Committed demo files: the trusted issuer's public key and Alice's test credential.
const readJson = (rel: string) => JSON.parse(readFileSync(new URL(rel, import.meta.url), 'utf8')) as unknown;
const DS_PUB = readJson('../../issuer/ds.pub.json') as { x: string; y: string };
const ALICE = parseCredential(readJson('../../creds/alice.json'));
const currentEpoch = () => BigInt(Math.floor(Date.now() / 1000 / 3600));

const logger = pino({
  level: process.env['LOG_LEVEL'] ?? 'info',
  transport: { target: 'pino-pretty' },
});

const network = process.env['MIDNIGHT_NETWORK'] ?? 'local';

describe(`Helikia Contract (${network})`, () => {
  let wallet: MidnightWalletProvider;
  let providers: HelikiaProviders;
  let contractAddress: ContractAddress;
  // @generated-stub begin contract-providers sha=e3b0c44298fc
  // @generated-stub end contract-providers

  const config = getConfig();
  const isRemote = network !== 'local';
  // A wallet syncs from genesis the first time (saved state makes later runs
  // fast): the timeout covers that first sync.
  const syncTimeoutMs = Number(
    process.env['MIDNIGHT_SYNC_TIMEOUT_MS'] ?? (isRemote ? 120 * 60_000 : 10 * 60_000),
  );

  // Reads the contract's public ledger state.
  // @generated-stub begin ledger-fields sha=86a94e4de591
  // Public ledger fields:
  //   adminPk: Bytes<32>
  //   itemTailHash: Bytes<32>
  //   issuers: MerkleTree
  //   issuerCount: Counter
  //   sites: Map<Bytes<32>, Boolean>
  //   nullifiers: Set
  //   sessions: Map<Bytes<32>, Bytes<32>>
  //   passes: Counter
  // @generated-stub end ledger-fields
  async function queryLedger() {
    const state = await providers.publicDataProvider.queryContractState(contractAddress);
    expect(state).not.toBeNull();
    return ledger(ledgerState(state));
  }

  beforeAll(async () => {
    const envConfig: EnvironmentConfiguration = {
      walletNetworkId: config.networkId,
      networkId: config.networkId,
      indexer: config.indexer,
      indexerWS: config.indexerWS,
      node: config.node,
      nodeWS: config.nodeWS,
      faucet: config.faucet,
      proofServer: config.proofServer,
    };

    // Locally this is the genesis-funded Alice seed. On a remote network it is
    // the shared Alice wallet from the repo-root .env.<network>, which syncs
    // from genesis (about 6 minutes on preprod).
    // startWallet builds, starts and syncs it, and on a remote network waits
    // until it is funded. A second wallet (a tipper, a bidder) is two lines:
    //   bob = await startWallet(logger, envConfig, { network, role: 'BOB', faucet: config.faucet, syncTimeoutMs });
    //   bobProviders = buildProviders(bob, zkConfigPath, config);
    wallet = await startWallet(logger, envConfig, { network, faucet: config.faucet, syncTimeoutMs });

    providers = buildProviders(wallet, zkConfigPath, config);
    // @generated-stub begin contract-providers-init sha=e3b0c44298fc
    // @generated-stub end contract-providers-init
    logger.info(`Providers initialized on '${network}'. Ready to test!`);
  });

  afterAll(async () => {
    if (wallet) {
      logger.info('Stopping wallet...');
      await wallet.stop();
    }
  });

  // ---------------------------------------------------------------------------
  // Everything above is generated boilerplate. Your tests begin here.
  // ---------------------------------------------------------------------------

  // Other contracts first: a test-only token usually feeds this contract's
  // constructor (its token color, say).
  // @generated-stub begin contract-deploys sha=e3b0c44298fc
  // @generated-stub end contract-deploys

  it('deploys the contract', async () => {
    const deployed: DeployedContract<Contract> = await deployContract(providers, {
      compiledContract: CompiledHelikiaContract,
      privateStateId: PRIVATE_STATE_ID,
      // @generated-stub begin private-state sha=edited
      initialPrivateState: createHelikiaPrivateState({ adminSecret: ADMIN_SECRET }),
      // @generated-stub end private-state
      // @generated-stub begin constructor-args sha=edited
      args: [ITEM_TAIL_HASH],
      // @generated-stub end constructor-args
    });

    contractAddress = deployed.deployTxData.public.contractAddress;
    logger.info(`Contract deployed at: ${contractAddress}`);
    expect(contractAddress).toBeDefined();
    expect(contractAddress.length).toBeGreaterThan(0);
  });

  // @generated-stub begin circuits sha=edited
  // Every circuit is exercised by the flow below.
  // @generated-stub end circuits

  const call = (privateStateId: string, circuitId: HelikiaCircuits, args: unknown[]) =>
    submitCallTx(providers, {
      compiledContract: CompiledHelikiaContract,
      contractAddress,
      privateStateId,
      circuitId,
      args,
    } as never);

  it('admin adds the demo issuer and registers the shop', async () => {
    await call(PRIVATE_STATE_ID, 'addIssuer', [
      { x: BigInt(`0x${DS_PUB.x}`), y: BigInt(`0x${DS_PUB.y}`), identity: false },
    ]);
    await call(PRIVATE_STATE_ID, 'registerSite', [SHOP]);
    const l = await queryLedger();
    expect(l.issuerCount).toBe(1n);
    expect(l.sites.member(SHOP)).toBe(true);
  });

  it('holder proves over-18 for the shop; the session appears; a replay is refused', async () => {
    const holderState: HelikiaPrivateState = createHelikiaPrivateState({ credential: ALICE });
    await providers.privateStateProvider.forContract(contractAddress).set(HOLDER_STATE_ID, holderState);

    // Time the proof itself (the proof server's work), separately from the submit.
    const proofTimes: number[] = [];
    const inner = providers.proofProvider;
    providers = {
      ...providers,
      proofProvider: {
        supportedEras: inner.supportedEras,
        proveTx: async (...a: Parameters<typeof inner.proveTx>) => {
          const t0 = performance.now();
          try {
            return await inner.proveTx(...a);
          } finally {
            proofTimes.push((performance.now() - t0) / 1000);
          }
        },
      } as typeof inner,
    };

    const session = randomBytes(32);
    const t0 = performance.now();
    let epoch = currentEpoch();
    try {
      await call(HOLDER_STATE_ID, 'provePass', [SHOP, session, epoch]);
    } catch (e) {
      // The hour turned between reading the clock and the block: retry once.
      if (!String(e).includes('Epoch is over')) throw e;
      epoch = currentEpoch();
      await call(HOLDER_STATE_ID, 'provePass', [SHOP, session, epoch]);
    }
    const total = (performance.now() - t0) / 1000;
    logger.info(
      `provePass: proof ${proofTimes.map((t) => `${t.toFixed(1)}s`).join(', ')}; prove+submit ${total.toFixed(1)}s`,
    );
    console.log(`HELIKIA_PROOF_SECONDS=${proofTimes.at(-1)?.toFixed(1)} TOTAL_SECONDS=${total.toFixed(1)}`);

    const l = await queryLedger();
    expect(l.passes).toBe(1n);
    expect(l.sessions.member(session)).toBe(true);
    expect(bytesToHex(l.sessions.lookup(session))).toBe(bytesToHex(SHOP));

    // Same credential, same site, same hour: refused locally, before proving.
    await expect(call(HOLDER_STATE_ID, 'provePass', [SHOP, randomBytes(32), epoch])).rejects.toThrow(
      'Credential already used on this site this hour',
    );
    expect((await queryLedger()).passes).toBe(1n);
  });
});
