// @vitest-environment node
//
// Runs the real compiled helikia contract in memory (no network, no proofs)
// to produce actual ledger states. Extend it with one call per circuit and
// assert on what the UI will display.
//
// Seed file: generated once by `npm run new:ui`, then yours to edit. The drift
// check ignores it.
import { describe, expectTypeOf, it } from "vitest";
import type { FinalizedCallTxData } from "@midnight-ntwrk/midnight-js-contracts";
import type { Contract } from "../midnight/contract";
import { addIssuer, registerSite, provePass } from "../midnight/helikia-api";

describe("helikia contract (in memory)", () => {
  // TODO: constructing the contract needs constructor args and an initial private state:
  //   constructor:   contract.initialState(context, tailHash_0: Uint8Array)
  //   private state: createHelikiaPrivateState(opts: { adminSecret?: Uint8Array; credential?: HelikiaCredential } = {})
  // Take the values from the Node test in examples/helikia/src/test/.
  it.todo("constructs and decodes the initial ledger");

  // TODO: one test per circuit, asserting on the ledger the UI will show:
  // compact-runtime 0.21 is async, and createCircuitContext takes one options object:
  //   const ctx = createCircuitContext({ circuitId: "<circuit>",
  //     contractAddress: dummyContractAddress(), coinPublicKeyOrZswapState: COIN_PK,
  //     contractState: currentContractState.data, privateState: createInitialPrivateState() });
  //   const { result, context } = await contract.impureCircuits.<circuit>(ctx, ...args);
  //   expect(ledger(context.callContext.currentQueryContext.state)).toEqual(...);
  it.todo("addIssuer(pk)");
  it.todo("registerSite(siteId)");
  it.todo("provePass(siteId, sessionId, epoch)");
});

// Checked by `tsc -b` (the typecheck script); expectTypeOf does nothing at
// runtime. Each wrapper must hit the callTx overload that proves, submits and
// waits for finalization, and take exactly the circuit's arguments (counted
// from contract-info.json) after the contract handle.
describe("helikia circuit wrappers (types)", () => {
  it("submit through callTx with exactly the circuit's arguments", () => {
    expectTypeOf<Awaited<ReturnType<typeof addIssuer>>>().toEqualTypeOf<
      FinalizedCallTxData<Contract, "addIssuer">
    >();
    expectTypeOf<Parameters<typeof addIssuer>["length"]>().toEqualTypeOf<2>();
    expectTypeOf<Awaited<ReturnType<typeof registerSite>>>().toEqualTypeOf<
      FinalizedCallTxData<Contract, "registerSite">
    >();
    expectTypeOf<Parameters<typeof registerSite>["length"]>().toEqualTypeOf<2>();
    expectTypeOf<Awaited<ReturnType<typeof provePass>>>().toEqualTypeOf<
      FinalizedCallTxData<Contract, "provePass">
    >();
    expectTypeOf<Parameters<typeof provePass>["length"]>().toEqualTypeOf<4>();
  });
});
