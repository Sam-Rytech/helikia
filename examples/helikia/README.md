# Helikia Example

> TODO: one paragraph describing what this example demonstrates.

## Set up

Install dependencies (from the repo root — one lockfile for the whole workspace):

```bash
npm install
```

## Compile the contract

Write your contract in `contract/helikia.compact`, then:

```bash
npm run compile
```

## Start the local Midnight network

Ensure the Docker engine is running, then:

```bash
npm run env:up
```

## Run the test suite

```bash
npm run wait:dust     # wait until the dev wallet has spendable DUST for fees
npm run test:local
```

Tear the network down when finished:

```bash
npm run env:down
```

This example is set up for a local devnet running via Docker.

To run it against **preprod** or **preview** instead, start a local proof server
(`npm run proof:up`), then from the repo root run `npm run wallets:new`, fund the
printed addresses at the faucet, and run `npm run test:preprod`. The wallet seeds
live in one repo-root `.env.<network>` that every example shares. A new
wallet's first sync skips the Ledger 8 DUST history, about 6 minutes on
preprod; later runs sync only the blocks since the last one.

## Deploy

`npm run deploy` deploys the contract to the local network without the UI or the
test suite; `npm run deploy:preview` and `npm run deploy:preprod` deploy to those
networks. `npm run deploy <contract>` deploys another contract under `contract/`.
The constructor arguments and initial private state come from
`contract/deploy-args.ts`, and the address lands in `deployments/<network>.json`.
Off local, set `MIDNIGHT_PRIVATE_STATE_PASSWORD` in the repo-root
`.env.<network>`: it encrypts the private state and signing key kept in
`.mnkit/private-state/<network>`. It needs at least 16 characters, with 3 of
upper case, lower case, digits and symbols, no character more than 3 times in
a row, and no runs like `1234` or `abcd`; `deploy` checks it before it spends
anything.
