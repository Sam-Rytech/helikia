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
import type { HelikiaCredential } from "../../../contract/witnesses.js";
import { pureCircuits } from "./contract";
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

// ---------------------------------------------------------------------------
// Holder side (the /wallet page). Browser-only: no @noble, WebCrypto for SHA-256.
// The circuit itself re-checks everything locally before proving; these
// pre-checks only turn a doomed call into a readable message before the
// minute-long proof starts.
// ---------------------------------------------------------------------------


/** Layout of the fixed test-mdoc template (issuer/template.ts; asserted by issuer/layout.test.ts). */
export const SIG_LEN = 508;
export const ITEM_LEN = 100;

export type ImportedCredential = {
  displayName: string;
  validUntil: string;
  issuerKeyHex: string;
  /** The holder's own attributes, decoded from the signed items (shown only on this device). */
  familyName: string | null;
  givenName: string | null;
  birthDate: string | null;
  /** What the signed age_over_18 item says (its last byte: f5 true, f4 false). */
  over18: boolean;
  credential: HelikiaCredential;
};

const hexBytes = (h: unknown, what: string, len?: number): Uint8Array => {
  if (typeof h !== "string" || !/^([0-9a-f]{2})+$/i.test(h)) throw new Error(`${what} is not hex`);
  const b = Uint8Array.from(h.match(/../g)!.map((x) => parseInt(x, 16)));
  if (len !== undefined && b.length !== len) throw new Error(`${what} is ${b.length} bytes; this template needs ${len}`);
  return b;
};

/**
 * Reads the elementValue of an IssuerSignedItemBytes when it is a text string
 * (optionally under a tag, e.g. birth_date's #6.1004). Display only.
 */
function itemText(itemHex: string | undefined): string | null {
  if (!itemHex) return null;
  const b = hexBytes(itemHex, "item");
  const key = Uint8Array.of(0x6c, ...new TextEncoder().encode("elementValue")); // 6c "elementValue"
  let i = -1;
  outer: for (let p = 0; p + key.length <= b.length; p++) {
    for (let j = 0; j < key.length; j++) if (b[p + j] !== key[j]) continue outer;
    i = p + key.length;
  }
  if (i < 0) return null;
  if (b[i] === 0xd9) i += 3; // tag with a 2-byte number (1004)
  const head = b[i]!;
  let len: number;
  if (head >= 0x60 && head <= 0x77) {
    len = head - 0x60;
    i += 1;
  } else if (head === 0x78) {
    len = b[i + 1]!;
    i += 2;
  } else {
    return null;
  }
  return new TextDecoder().decode(b.slice(i, i + len));
}

/** Parses a creds/*.json file (format helikia-test-mdoc-v1) for the witnesses. */
export function parseCredentialFile(json: unknown): ImportedCredential {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const c = json as Record<string, any>;
  if (c?.format !== "helikia-test-mdoc-v1") throw new Error("That file isn't a Helikia test credential.");
  const big = (h: unknown, what: string): bigint => {
    hexBytes(h, what, 32);
    return BigInt(`0x${h as string}`);
  };
  const credential: HelikiaCredential = {
    sigStructure: hexBytes(c.sigStructure, "sigStructure", SIG_LEN),
    ageItem: hexBytes(c.ageItem, "ageItem", ITEM_LEN),
    signature: { r: big(c.signature?.r, "signature r"), s: big(c.signature?.s, "signature s") },
    issuerPub: { x: big(c.issuerPub?.x, "issuer x"), y: big(c.issuerPub?.y, "issuer y") },
  };
  return {
    displayName: String(c.displayName ?? "Test credential"),
    validUntil: String(c.validUntil ?? ""),
    issuerKeyHex: String(c.issuerPub.x),
    familyName: itemText(c.otherItems?.family_name),
    givenName: itemText(c.otherItems?.given_name),
    birthDate: itemText(c.otherItems?.birth_date),
    over18: credential.ageItem[ITEM_LEN - 1] === 0xf5,
    credential,
  };
}

export async function sha256(bytes: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(bytes)));
}

/** Reads the decoded public ledger through the connected wallet's indexer. */
export async function readLedger(providers: HelikiaProviders, address: ContractAddress): Promise<Ledger> {
  const read = await providers.publicDataProvider.queryContractState(address);
  if (read === null) throw new Error("No Helikia contract at that address on this network.");
  return ledger(contractStateData(read));
}

/**
 * The provePass guards, checked against public state before proving. Returns
 * the reason the circuit would refuse, in plain words, or null.
 */
export async function precheckPass(
  l: Ledger,
  imported: ImportedCredential,
  site: Uint8Array,
  session: Uint8Array,
  epoch: bigint,
): Promise<string | null> {
  if (imported.validUntil && new Date(imported.validUntil).getTime() < Date.now())
    return "This credential has expired.";
  if (!l.sites.member(site)) return "This shop isn't registered with Helikia.";
  if (l.sessions.member(session)) return "This checkout session was already used. Go back to the shop and start again.";
  const { x, y } = imported.credential.issuerPub;
  let leaf: Uint8Array;
  try {
    leaf = pureCircuits.issuerLeaf({ x, y, identity: false });
  } catch {
    return "The issuer key in this credential isn't a valid P-256 key.";
  }
  if (l.issuers.findPathForLeaf(leaf) === undefined) return "Your credential's issuer isn't on Helikia's trust list.";
  const h = await sha256(imported.credential.sigStructure);
  if (l.nullifiers.member(pureCircuits.nullifierOf(h, site, epoch)))
    return "You already verified with this credential at this shop in the last hour. Try again next hour, or use another credential.";
  return null;
}

/** Puts the credential in this tab's private state, then proves and submits provePass. */
export async function provePassWith(
  providers: HelikiaProviders,
  contract: HelikiaContract,
  address: ContractAddress,
  credential: HelikiaCredential,
  site: Uint8Array,
  session: Uint8Array,
  epoch: bigint,
) {
  await providers.privateStateProvider.forContract(address).set(PRIVATE_STATE_ID, { credential });
  return contract.callTx.provePass(site, session, epoch);
}
