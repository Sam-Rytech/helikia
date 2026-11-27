// This file is part of example-helikia.
// SPDX-License-Identifier: Apache-2.0
//
// Shared plumbing for the Helikia CLIs (scripts/admin.ts, scripts/pass.ts),
// following examples/voting/scripts/cli.ts: one fee-paying wallet per run, the
// circuit's private state set just before each call, and the contract address
// from deployments/<network>.json unless --contract is given.
//
//   MIDNIGHT_NETWORK=local|preview|preprod (default local). Off local, the
//   repo-root .env.<network> is loaded (seeds, BLOCKFROST_PROJECT_ID).

import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { WebSocket } from 'ws';
import pino from 'pino';
import { submitCallTx } from '@midnight-ntwrk/midnight-js-contracts';
import { indexerPublicDataProvider } from '@midnight-ntwrk/midnight-js-indexer-public-data-provider';
import type { EnvironmentConfiguration } from '@midnight-ntwrk/testkit-js';
import { CompiledHelikiaContract, ledger, zkConfigPath, type Ledger } from '../contract/index.js';
import type { HelikiaPrivateState } from '../contract/witnesses.js';
import { readDeployments } from './deployments.js';
import { relayProofProvider } from './proof-relay.js';
import { buildProviders, ledgerState, type HelikiaCircuits, type HelikiaProviders } from './providers.js';
import { MidnightWalletProvider, resolveWallet, syncWallet, waitForDust, waitForNightThenDust } from './wallet.js';

// @ts-expect-error WebSocket global assignment for apollo
globalThis.WebSocket = WebSocket;

export const network = process.env['MIDNIGHT_NETWORK'] ?? 'local';
export const isRemote = network !== 'local';
if (isRemote) {
  const dir = fileURLToPath(new URL('../../../', import.meta.url));
  for (const [k, v] of Object.entries(loadEnv(network, dir, ''))) if (process.env[k] === undefined) process.env[k] = v;
}

export const logger = pino({ level: process.env['LOG_LEVEL'] ?? 'warn', transport: { target: 'pino-pretty' } });

// Imported lazily: the network configs read the environment when they load.
export const config = (await import('./config.js')).getConfig();

export const die = (msg: string): never => {
  console.error(`✖ ${msg}`);
  process.exit(1);
};

export function contractAddress(override?: string): string {
  if (override) return override;
  const address = readDeployments(network)?.contracts['helikia']?.address;
  return address ?? die(`No helikia contract in deployments/${network}.json. Run \`npm run deploy\` first, or pass --contract <address>.`);
}

export async function readLedger(address: string): Promise<Ledger> {
  const pdp = indexerPublicDataProvider(config.indexer, config.indexerWS);
  return ledger(ledgerState(await pdp.queryContractState(address)));
}

/**
 * The latest block's time in Unix seconds: the clock `provePass`'s epoch check
 * uses. The local clock can be off; the indexer reports milliseconds.
 */
export async function chainNow(): Promise<number> {
  try {
    const res = await fetch(config.indexer, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: '{ block { timestamp } }' }),
    });
    const ts = ((await res.json()) as { data?: { block?: { timestamp?: unknown } } }).data?.block?.timestamp;
    if (typeof ts === 'number') return Math.floor(ts / 1000);
  } catch {
    // fall through to the local clock
  }
  console.warn("! Couldn't read the latest block time from the indexer; using this machine's clock.");
  return Math.floor(Date.now() / 1000);
}

export type Session = { providers: HelikiaProviders; stop: () => Promise<void> };

export async function openSession(walletRole = 'ALICE'): Promise<Session> {
  const envConfig: EnvironmentConfiguration = { walletNetworkId: config.networkId, ...config };
  const setup = resolveWallet(network, walletRole);
  const wallet = await MidnightWalletProvider.build(logger, envConfig, setup.secret);
  await wallet.start();
  const timeout = Number(process.env['MIDNIGHT_SYNC_TIMEOUT_MS'] ?? (isRemote ? 120 : 10) * 60_000);
  console.log(`… syncing the ${setup.role} wallet on ${network}`);
  await syncWallet(logger, wallet.wallet, timeout);
  if (isRemote) {
    await waitForNightThenDust(logger, wallet.wallet, wallet.unshieldedKeystore, envConfig, config.faucet, {
      label: setup.role,
    });
  } else {
    await waitForDust(logger, wallet.wallet, 1, timeout, config.indexer);
  }
  // A throwaway private-state store: each call sets the state it needs, and
  // nothing (admin secret, credential) outlives this process.
  const providers = buildProviders(wallet, zkConfigPath, config);
  // PROOF_RELAY_URL: prove through scripts/proof-relay.ts (the browser's path) instead of the proof server.
  const relay = process.env['PROOF_RELAY_URL'];
  if (relay) {
    console.log(`  proving through the relay at ${relay}`);
    return { providers: { ...providers, proofProvider: relayProofProvider(relay) }, stop: () => wallet.stop() };
  }
  return { providers, stop: () => wallet.stop() };
}

export async function withSession<T>(walletRole: string, fn: (s: Session) => Promise<T>): Promise<T> {
  const s = await openSession(walletRole);
  try {
    return await fn(s);
  } finally {
    await s.stop().catch(() => undefined);
  }
}

export type CallResult = { txId: string; blockHeight: number; proofSeconds: number; totalSeconds: number };

/** Submits one circuit call with `who` as its private state; times the proof. */
export async function call(
  s: Session,
  address: string,
  who: HelikiaPrivateState,
  circuitId: HelikiaCircuits,
  args: unknown[],
): Promise<CallResult> {
  const id = 'HelikiaCliState';
  await s.providers.privateStateProvider.forContract(address).set(id, who);
  let proofSeconds = 0;
  const inner = s.providers.proofProvider;
  const providers: HelikiaProviders = {
    ...s.providers,
    proofProvider: {
      supportedEras: inner.supportedEras,
      proveTx: async (...a: Parameters<typeof inner.proveTx>) => {
        const t0 = performance.now();
        try {
          return await inner.proveTx(...a);
        } finally {
          proofSeconds += (performance.now() - t0) / 1000;
        }
      },
    } as typeof inner,
  };
  console.log(`… ${circuitId}: proving and submitting`);
  const t0 = performance.now();
  const tx = await submitCallTx(providers, {
    compiledContract: CompiledHelikiaContract,
    contractAddress: address,
    privateStateId: id,
    circuitId,
    args,
  } as never);
  const totalSeconds = (performance.now() - t0) / 1000;
  const pub = (tx as { public: { txId: string; blockHeight: number } }).public;
  console.log(
    `✔ ${circuitId} in block ${pub.blockHeight} (tx ${pub.txId}) — proof ${proofSeconds.toFixed(1)}s, total ${totalSeconds.toFixed(1)}s`,
  );
  return { txId: pub.txId, blockHeight: pub.blockHeight, proofSeconds, totalSeconds };
}
