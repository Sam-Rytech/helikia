// Contract operations the UI calls. Each one is the browser counterpart of a
// step in the Node test (examples/helikia/src/test/); the only difference is
// where `providers` came from.
//
// Seed file: generated once by `npm run new:ui` from contract-info.json, then
// yours to edit. The drift check ignores it.
import {
  deployContract,
  findDeployedContract,
  type FoundContract,
} from "@midnight-ntwrk/midnight-js-contracts";
import type { ContractAddress } from "@midnight-ntwrk/midnight-js-protocol/v9/compact-runtime";
import { map, type Observable } from "rxjs";
import {
  CompiledHelikiaContract,
  type HelikiaPrivateState,
  PRIVATE_STATE_ID,
  type Contract,
  ledger,
  type Ledger,
} from "./contract";
import { contractStateData } from "./providers";
import type { HelikiaProviders } from "./providers";

export type HelikiaContract = FoundContract<Contract>;

/** The contract constructor's arguments (everything after the context). */
export type ConstructorArgs =
  Parameters<Contract["initialState"]> extends [unknown, ...infer A] ? A : never;

/**
 * Deploy a fresh helikia contract. The wallet is asked to balance and sign
 * the deploy tx.
 */
export async function deployHelikia(
  providers: HelikiaProviders,
  initialPrivateState: HelikiaPrivateState,
  args: ConstructorArgs,
): Promise<{ contract: HelikiaContract; address: ContractAddress }> {
  const deployed = await deployContract(providers, {
    compiledContract: CompiledHelikiaContract,
    privateStateId: PRIVATE_STATE_ID,
    initialPrivateState,
    args,
  });
  return {
    contract: deployed,
    address: deployed.deployTxData.public.contractAddress,
  };
}

/**
 * Attach to an existing deployment by address. findDeployedContract fetches
 * the on-chain state and checks that its verifier keys match the ones we serve
 * (a wrong address or a different contract fails here, before any tx).
 *
 * Private state: findDeployedContract *overwrites* whatever is stored under
 * PRIVATE_STATE_ID whenever it is given an `initialPrivateState`. So reuse the
 * stored state when there is one (a reload, or the deployer re-joining with a
 * persistent store) and only fall back to a fresh initial state otherwise.
 */
export async function joinHelikia(
  providers: HelikiaProviders,
  address: ContractAddress,
  initialPrivateState: () => HelikiaPrivateState,
): Promise<HelikiaContract> {
  const stored = await providers.privateStateProvider.forContract(address).get(PRIVATE_STATE_ID);
  if (stored !== null) {
    return findDeployedContract(providers, {
      compiledContract: CompiledHelikiaContract,
      contractAddress: address,
      privateStateId: PRIVATE_STATE_ID,
    });
  }
  return findDeployedContract(providers, {
    compiledContract: CompiledHelikiaContract,
    contractAddress: address,
    privateStateId: PRIVATE_STATE_ID,
    initialPrivateState: initialPrivateState(),
  });
}

// One wrapper per provable circuit. midnight-js runs the circuit locally,
// proves it (wallet or proof server), then gets the wallet to balance and
// submit it. Each resolves once the tx is final on chain.

/**
 * A circuit's arguments without its leading CircuitContext, i.e. what
 * `contract.callTx.<circuit>(...)` takes. Not `Parameters<callTx[c]>`: callTx
 * members are overloaded, and `Parameters` picks the last overload, whose
 * first parameter is a TransactionContext.
 */
export type CircuitArgs<K extends keyof Contract["provableCircuits"]> =
  Parameters<Contract["provableCircuits"][K]> extends [unknown, ...infer A] ? A : never;

/** Circuit `addIssuer(pk)`. */
export async function addIssuer(
  contract: HelikiaContract,
  ...args: CircuitArgs<"addIssuer">
) {
  return contract.callTx.addIssuer(...args);
}

/** Circuit `registerSite(siteId)`. */
export async function registerSite(
  contract: HelikiaContract,
  ...args: CircuitArgs<"registerSite">
) {
  return contract.callTx.registerSite(...args);
}

/** Circuit `provePass(siteId, sessionId, epoch)`. */
export async function provePass(
  contract: HelikiaContract,
  ...args: CircuitArgs<"provePass">
) {
  return contract.callTx.provePass(...args);
}

/**
 * Live view of the public ledger. The indexer pushes each new contract state
 * over its websocket, and the compiler-generated `ledger()` decodes it.
 */
export function ledger$(
  providers: HelikiaProviders,
  address: ContractAddress,
): Observable<Ledger> {
  return providers.publicDataProvider
    .contractStateObservable(address, { type: "latest" })
    .pipe(map(({ value }) => ledger(contractStateData(value))));
}
