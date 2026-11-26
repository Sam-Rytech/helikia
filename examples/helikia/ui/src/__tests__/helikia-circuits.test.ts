// @vitest-environment node
//
// Runs the real compiled helikia contract in memory (no network, no proofs)
// with the committed demo files the browser uses: issuer/ds.pub.json and
// creds/alice.json. Checks the UI's own credential parsing and pre-checks
// against what the circuit actually accepts and refuses.
import { readFileSync } from "node:fs";
import { describe, expect, expectTypeOf, it } from "vitest";
import type { FinalizedCallTxData } from "@midnight-ntwrk/midnight-js-contracts";
import {
  createCircuitContext,
  createConstructorContext,
  dummyContractAddress,
  type ChargedState,
} from "@midnight-ntwrk/midnight-js-protocol/v9/compact-runtime";
import { Contract, type Contract as ContractT, ledger, pureCircuits } from "../midnight/contract";
import { createHelikiaPrivateState, witnesses, type HelikiaPrivateState } from "../../../contract/witnesses.js";
import {
  addIssuer,
  parseCredentialFile,
  precheckPass,
  provePass,
  registerSite,
  sha256,
} from "../midnight/helikia-api";
import { DEMO_SITE_NAME, epochOf, siteIdOf, toHex } from "../lib/helikia-public";

const COIN_PK = "00".repeat(32);
const ADMIN = createHelikiaPrivateState({ adminSecret: new Uint8Array(32).fill(7) });
const NOW = Math.floor(Date.now() / 1000);
const EPOCH = epochOf(NOW);
const read = (rel: string) => JSON.parse(readFileSync(new URL(rel, import.meta.url), "utf8")) as unknown;
const DS_PUB = read("../../../issuer/ds.pub.json") as { x: string; y: string };
const ALICE_JSON = read("../../../creds/alice.json");
// itemTailHash = sha256(6b"age_over_18"6c"elementValue"f5), as deployed.
const TAIL = Uint8Array.of(
  0x6b, ...new TextEncoder().encode("age_over_18"), 0x6c, ...new TextEncoder().encode("elementValue"), 0xf5,
);

const contract = new Contract<HelikiaPrivateState>(witnesses);

async function call(state: ChargedState, ps: HelikiaPrivateState, circuit: "addIssuer" | "registerSite" | "provePass", ...args: unknown[]) {
  const ctx = createCircuitContext({
    circuitId: circuit,
    contractAddress: dummyContractAddress(),
    coinPublicKeyOrZswapState: COIN_PK,
    contractState: state,
    privateState: ps,
    time: NOW,
  });
  const fn = contract.impureCircuits[circuit] as (c: typeof ctx, ...a: unknown[]) => Promise<{ context: typeof ctx }>;
  const { context } = await fn(ctx, ...args);
  return context.callContext.currentQueryContext.state as ChargedState;
}

async function setUp() {
  const { currentContractState } = await contract.initialState(createConstructorContext(ADMIN, COIN_PK), await sha256(TAIL));
  let state = currentContractState.data;
  state = await call(state, ADMIN, "addIssuer", { x: BigInt(`0x${DS_PUB.x}`), y: BigInt(`0x${DS_PUB.y}`), identity: false });
  const site = await siteIdOf(DEMO_SITE_NAME);
  state = await call(state, ADMIN, "registerSite", site);
  return { state, site };
}

describe("helikia contract with the demo files (in memory)", () => {
  it("parses creds/alice.json the way the wallet page shows it", () => {
    const c = parseCredentialFile(ALICE_JSON);
    expect(c.displayName).toBe("Alice (test)");
    expect(c.givenName).toBe("Alice");
    expect(c.familyName).toBe("Testperson");
    expect(c.birthDate).toBe("1995-03-14");
    expect(c.over18).toBe(true);
    expect(c.credential.sigStructure.length).toBe(508);
    expect(c.credential.ageItem.length).toBe(100);
  });

  it("rejects a file that isn't a Helikia credential, or a wrong-length one", () => {
    expect(() => parseCredentialFile({ format: "something-else" })).toThrow("isn't a Helikia test credential");
    const bad = { ...(ALICE_JSON as object), sigStructure: "00" };
    expect(() => parseCredentialFile(bad)).toThrow("this template needs 508");
  });

  it("admin adds the demo issuer and registers the shop; the ledger shows it", async () => {
    const { state, site } = await setUp();
    const l = ledger(state);
    expect(l.issuerCount).toBe(1n);
    expect(l.sites.member(site)).toBe(true);
    expect(l.passes).toBe(0n);
  });

  it("the pre-check passes, provePass lands the session, and the pre-check then refuses a replay", async () => {
    const { state, site } = await setUp();
    const alice = parseCredentialFile(ALICE_JSON);
    const session = crypto.getRandomValues(new Uint8Array(32));
    expect(await precheckPass(ledger(state), alice, site, session, EPOCH)).toBeNull();

    const after = await call(state, createHelikiaPrivateState({ credential: alice.credential }), "provePass", site, session, EPOCH);
    const l = ledger(after);
    expect(l.passes).toBe(1n);
    expect(toHex(l.sessions.lookup(session))).toBe(toHex(site));
    const h = await sha256(alice.credential.sigStructure);
    expect(l.nullifiers.member(pureCircuits.nullifierOf(h, site, EPOCH))).toBe(true);

    expect(await precheckPass(l, alice, site, crypto.getRandomValues(new Uint8Array(32)), EPOCH)).toMatch(
      "already verified with this credential at this shop",
    );
    expect(await precheckPass(l, alice, site, session, EPOCH)).toMatch("session was already used");
  });

  it("the pre-check refuses an unregistered site and an untrusted issuer, like the circuit", async () => {
    const { state, site } = await setUp();
    const alice = parseCredentialFile(ALICE_JSON);
    const session = crypto.getRandomValues(new Uint8Array(32));
    expect(await precheckPass(ledger(state), alice, await siteIdOf("nope"), session, EPOCH)).toMatch("isn't registered");
    // A real P-256 key that isn't on the trust list.
    const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]);
    const raw = new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey)); // 04 || X || Y
    const big = (b: Uint8Array) => BigInt(`0x${toHex(b)}`);
    const rogue = { ...alice, credential: { ...alice.credential, issuerPub: { x: big(raw.slice(1, 33)), y: big(raw.slice(33)) } } };
    expect(await precheckPass(ledger(state), rogue, site, session, EPOCH)).toMatch("isn't on Helikia's trust list");
    const offCurve = { ...alice, credential: { ...alice.credential, issuerPub: { x: 1n, y: 2n } } };
    expect(await precheckPass(ledger(state), offCurve, site, session, EPOCH)).toMatch("isn't a valid P-256 key");
  });
});

// Checked by `tsc -b`: each wrapper submits through callTx with exactly the circuit's arguments.
describe("helikia circuit wrappers (types)", () => {
  it("submit through callTx with exactly the circuit's arguments", () => {
    expectTypeOf<Awaited<ReturnType<typeof addIssuer>>>().toEqualTypeOf<FinalizedCallTxData<ContractT, "addIssuer">>();
    expectTypeOf<Parameters<typeof addIssuer>["length"]>().toEqualTypeOf<2>();
    expectTypeOf<Awaited<ReturnType<typeof registerSite>>>().toEqualTypeOf<FinalizedCallTxData<ContractT, "registerSite">>();
    expectTypeOf<Parameters<typeof registerSite>["length"]>().toEqualTypeOf<2>();
    expectTypeOf<Awaited<ReturnType<typeof provePass>>>().toEqualTypeOf<FinalizedCallTxData<ContractT, "provePass">>();
    expectTypeOf<Parameters<typeof provePass>["length"]>().toEqualTypeOf<4>();
  });
});
