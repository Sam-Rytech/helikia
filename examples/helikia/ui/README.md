# Helikia UI

Browser frontend for `examples/helikia`: connect a Midnight wallet,
deploy or join the contract, watch its public ledger, and call its circuits.

Scaffolded by `npm run new:ui helikia` from `packages/mnkit/templates/ui/`. See
`AGENTS.md` next to this file for which files are template-owned and
which are yours, and for the verification checklist.

TODO: describe what this UI adds on top of the scaffold.

## Run

```bash
npm run compile -w @midnight-ntwrk/example-helikia          # contract first
cd examples/helikia && npm run env:up && npm run wait:dust  # local devnet
npm run dev -w @midnight-ntwrk/example-helikia-ui           # http://localhost:5173
```

On the local devnet, give your browser wallet DUST (and NIGHT) with
`npm run fund:wallet <mn_dust_…> [mn_addr_…]`, run from the repo root (npm runs
only the current workspace's scripts). The page prints the exact command when the connected wallet has no DUST.

If a deploy or call fails with `Failed to fetch` before proving starts, check
the indexer in the wallet's network settings. The UI uses the endpoints the
wallet reports, and the old `indexer.mainnet.midnight.network` and
`indexer.preprod.midnight.network` hosts return 410 Gone.

## Scripts

| Script | What it does |
|---|---|
| `dev` | copies ZK assets into `public/`, then runs Vite |
| `build` | copies ZK assets, typechecks, builds to `dist/` |
| `typecheck` | `tsc -b` |
| `test:unit` | vitest (jsdom + an in-memory circuit test) |
