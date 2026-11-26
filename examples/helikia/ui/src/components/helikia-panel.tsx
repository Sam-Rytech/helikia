// Seed file: generated once by `npm run new:ui`, then yours to edit. The drift
// check ignores it. Replace the ledger readout and the generic circuit forms
// with the example's own UI; keep <DeploymentCard> as step 1.
import { useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CircuitForm } from "@/components/circuit-form";
import { DeploymentCard } from "@/components/deployment-card";
import { useContractState } from "@/hooks/use-contract-state";
import { useDeployment } from "@/hooks/use-deployment";
import type { ArgSpec } from "@/lib/circuit-args";
import { formatLedgerValue, type LedgerField } from "@/lib/ledger-format";
import {
  ledger$,
  registerSite,
  provePass,
  type CircuitArgs,
  type HelikiaContract,
} from "@/midnight/helikia-api";

/** Exported ledger fields and how they're stored, from contract-info.json. */
const LEDGER_FIELDS: LedgerField[] = [
  { name: "adminPk", storage: "Cell" },
  { name: "itemTailHash", storage: "Cell" },
  { name: "issuers", storage: "MerkleTree" },
  { name: "issuerCount", storage: "Counter" },
  { name: "sites", storage: "Map" },
  { name: "nullifiers", storage: "Set" },
  { name: "sessions", storage: "Map" },
  { name: "passes", storage: "Counter" },
];

/**
 * Provable circuits and their argument types, from contract-info.json. `args`
 * is null when an argument has no generic form (see lib/circuit-args.ts);
 * `todo` names it.
 */
type CircuitSpec = { name: string; args: ArgSpec[] } | { name: string; args: null; todo: string };
const CIRCUITS: CircuitSpec[] = [
  { name: "addIssuer", args: null, todo: "pk is a Secp256r1Point" },
  {
    name: "registerSite",
    args: [
      { name: "siteId", type: { kind: "bytes", length: 32 } },
    ],
  },
  {
    name: "provePass",
    args: [
      { name: "siteId", type: { kind: "bytes", length: 32 } },
      { name: "sessionId", type: { kind: "bytes", length: 32 } },
      { name: "epoch", type: { kind: "uint", max: 4294967295n } },
    ],
  },
];

/**
 * Submits a circuit through its wrapper in @/midnight/helikia-api and
 * resolves to the circuit's return value, which <CircuitForm> shows.
 */
const CALLS: Record<string, (contract: HelikiaContract, args: unknown[]) => Promise<unknown>> = {
  registerSite: async (contract, args) =>
    (await registerSite(contract, ...(args as CircuitArgs<"registerSite">))).private.result,
  provePass: async (contract, args) =>
    (await provePass(contract, ...(args as CircuitArgs<"provePass">))).private.result,
};

export function HelikiaPanel() {
  const deployment = useDeployment({
    // TODO: deployHelikia needs constructor args and an initial private state
    // (see helikia-api.ts, and the Node test for values). Collect them in a form passed as
    // <DeploymentCard deployForm={...}> that calls deployment.deploy(input), and
    // type the hook as useDeployment<HelikiaContract, YourInput>({ ... }).
    deploy: () => Promise.reject(new Error("TODO: supply constructor args and an initial private state to deployHelikia")),
    // TODO: joinHelikia needs a factory for this browser's initial private state
    // (only called when none is stored yet), e.g. (p, a) => joinHelikia(p, a, () => ...).
    join: () => Promise.reject(new Error("TODO: supply the initial private state to joinHelikia")),
  });
  const { providers, contract, address, busy, error, run } = deployment;

  const ledgerObservable = useMemo(
    () => (providers && address ? ledger$(providers, address) : null),
    [providers, address],
  );
  const { state, error: stateError } = useContractState(ledgerObservable);

  return (
    <div className="flex flex-col gap-6">
      <DeploymentCard deployment={deployment} />

      {providers && address && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>2. Ledger</CardTitle>
              <CardDescription>Public ledger fields, streamed live from the indexer.</CardDescription>
            </CardHeader>
            <CardContent>
              {state === null ? (
                <p className="text-sm text-muted-foreground">Loading...</p>
              ) : (
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                  {LEDGER_FIELDS.map((field) => (
                    <div key={field.name} className="contents">
                      <dt className="font-mono text-muted-foreground">{field.name}</dt>
                      <dd className="break-all font-mono">
                        {formatLedgerValue(field, state[field.name as keyof typeof state])}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
              {stateError && <p className="text-xs text-destructive">{stateError.message}</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>3. Circuits</CardTitle>
              <CardDescription>
                One generic form per circuit. Each call runs the circuit locally, proves it, then
                asks the wallet to balance and submit it. What a circuit returns is shown under
                its form.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {CIRCUITS.map((c) =>
                c.args ? (
                  <CircuitForm
                    key={c.name}
                    name={c.name}
                    args={c.args}
                    busy={busy === c.name}
                    disabled={busy !== null || !contract}
                    onSubmit={async (values) => {
                      let result: unknown;
                      const ok = await run(c.name, async () => {
                        const call = CALLS[c.name];
                        if (contract && call) result = await call(contract, values);
                      });
                      return ok ? { ok: true, result } : { ok: false };
                    }}
                  />
                ) : (
                  <p key={c.name} className="text-sm text-muted-foreground">
                    <code>{c.name}</code>: TODO, no generic form because {c.todo}. Build one here and
                    call its wrapper from @/midnight/helikia-api.
                  </p>
                ),
              )}
            </CardContent>
          </Card>
        </>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
