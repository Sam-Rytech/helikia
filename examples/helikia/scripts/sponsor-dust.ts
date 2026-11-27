// This file is part of example-helikia.
// SPDX-License-Identifier: Apache-2.0
//
// Sponsor DUST for a browser wallet on a remote network (preprod/preview).
//
//   MIDNIGHT_NETWORK=preprod npm run sponsor:dust -- <mn_dust_preprod1...> [--night 3000]
//
// DUST pays transaction fees and can't be transferred, but whoever registers
// NIGHT for DUST generation can name any DUST address as the receiver. So:
//   1. ALICE (funded, with DUST) sends --night NIGHT to BOB, if BOB has none.
//   2. BOB registers that NIGHT for DUST generation with the browser wallet's
//      DUST address as the receiver.
// The browser wallet then accrues DUST without signing anything. This is what
// the repo's local-only `npm run fund:wallet` does with the genesis wallet,
// using the same Wallet SDK calls (packages/fast-sync/src/local-funding.ts).
//
// Helikia uses it because 1AM's own "Generate DUST" registration failed on
// preprod with "Transaction submission error" (see PROGRESS.md).

import { parseArgs } from 'node:util';
import * as Rx from 'rxjs';
import { nativeToken } from '@midnight-ntwrk/midnight-js-protocol/v9';
import { ttlOneHour } from '@midnight-ntwrk/midnight-js-utils';
import { DustAddress, MidnightBech32m } from '@midnightntwrk/wallet-sdk';
import type { EnvironmentConfiguration } from '@midnight-ntwrk/testkit-js';
import { config, die, logger, network } from '../src/session.js';
import { MidnightWalletProvider, resolveWallet, syncWallet, waitForDust } from '../src/wallet.js';

const STAR_PER_NIGHT = 1_000_000n;

const { values: opts, positionals } = parseArgs({
  allowPositionals: true,
  options: { night: { type: 'string', default: '3000' } },
});
const dustArg = positionals.find((a) => a.startsWith('mn_dust_'));
if (!dustArg) die('usage: npm run sponsor:dust -- <mn_dust_...> [--night 3000]');
if (network === 'local') die('On the local devnet use `npm run fund:wallet` (repo root) instead.');

const envConfig: EnvironmentConfiguration = { walletNetworkId: config.networkId, ...config };
const receiver = MidnightBech32m.parse(dustArg!).decode(DustAddress, envConfig.walletNetworkId);
const amount = BigInt(opts.night!) * STAR_PER_NIGHT;
const syncTimeoutMs = Number(process.env['MIDNIGHT_SYNC_TIMEOUT_MS'] ?? 4 * 3600_000);
const night = nativeToken().raw;

async function open(role: string): Promise<MidnightWalletProvider> {
  const w = await MidnightWalletProvider.build(logger, envConfig, resolveWallet(network, role).secret);
  await w.start();
  console.log(`… syncing ${role}`);
  await syncWallet(logger, w.wallet, syncTimeoutMs);
  return w;
}

type Coins = Awaited<ReturnType<MidnightWalletProvider['wallet']['waitForSyncedState']>>['unshielded']['availableCoins'];
const nightCoins = (coins: Coins) => coins.filter((c) => c.utxo.type === night);

const alice = await open('ALICE');
const bob = await open('BOB');
try {
  let bobNight = nightCoins((await bob.wallet.waitForSyncedState()).unshielded.availableCoins);
  if (bobNight.length === 0) {
    await waitForDust(logger, alice.wallet, 1, syncTimeoutMs, config.indexer);
    const to = await bob.wallet.unshielded.getAddress();
    console.log(`… ALICE sends ${opts.night} NIGHT to BOB`);
    const recipe = await alice.wallet.transferTransaction(
      [{ type: 'unshielded', outputs: [{ type: night, receiverAddress: to, amount }] }],
      { ttl: ttlOneHour() },
    );
    const signed = await alice.wallet.signRecipe(recipe, (p) => alice.unshieldedKeystore.signDataAsync(p));
    console.log(`✔ transfer tx ${await alice.wallet.submitTransaction(await alice.wallet.finalizeRecipe(signed))}`);
    const state = await Rx.firstValueFrom(
      bob.wallet.state().pipe(Rx.filter((s) => nightCoins(s.unshielded.availableCoins).length > 0)),
    );
    bobNight = nightCoins(state.unshielded.availableCoins);
  }

  const unregistered = bobNight.filter((c) => c.meta.registeredForDustGeneration === false);
  if (unregistered.length === 0) {
    console.log("BOB's NIGHT is already registered for DUST generation (to whichever receiver it named).");
  } else {
    // A first registration pays its fee from the DUST its NIGHT has generated
    // so far, so wait until that covers it.
    const { fee } = await bob.wallet.estimateRegistration(unregistered);
    console.log(`… waiting until BOB's NIGHT has generated the registration fee (${fee})`);
    await bob.wallet.waitForGeneratedDust(unregistered, fee, { timeoutMs: syncTimeoutMs });
    const recipe = await bob.wallet.registerNightUtxosForDustGeneration(
      unregistered,
      bob.unshieldedKeystore.getPublicKey(),
      (p) => bob.unshieldedKeystore.signDataAsync(p),
      receiver,
    );
    const tx = await bob.wallet.submitTransaction(await bob.wallet.finalizeRecipe(recipe));
    console.log(`✔ BOB's ${opts.night} NIGHT now generates DUST for ${dustArg} (registration tx ${tx})`);
  }
} catch (err) {
  die(err instanceof Error ? (err.stack ?? err.message) : String(err));
} finally {
  await alice.stop().catch(() => undefined);
  await bob.stop().catch(() => undefined);
}
process.exit(0);
