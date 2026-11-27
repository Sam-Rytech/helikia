# Helikia browser app

One Vite + React app with three pages:

| Page | Who | Needs a wallet? | What it does |
|---|---|---|---|
| `/shop` | the merchant (Vinoteca, a demo wine shop) | No | Locks checkout, sends the customer to `/wallet` with its site id and a fresh session id, and polls the contract's public `sessions` map every 4 s. Checkout unlocks when the pass lands. |
| `/wallet` | the holder | Yes (Lace or 1AM) | Imports a `creds/*.json` test credential into this tab only, shows it as an ID card with everything but "Over 18" redacted, and proves `provePass` for the shop that asked. |
| `/verify` | anyone | No | Reads the contract's public state straight from a Midnight indexer: whether a session passed, and for which site, plus totals. |

This UI started from `npm run new:ui` and was then **ejected** (no `new-ui.json`), because the
template puts every page behind a wallet connection and the shop and checker must work
without one. The wallet, provider and proving plumbing is still the template's.

## Run it locally

From `examples/helikia`, with the full compile done (`npm run compile`):

```bash
npm run env:up && npm run wait:dust
npm run deploy
npm run admin -- add-issuer
npm run admin -- register-site
cd ui && npm run dev
```

Open http://localhost:5173/shop. The contract address comes from `deployments/<network>.json`
(or `?contract=` in the URL). The wallet page needs a Midnight browser wallet set to the
same network, with DUST: on the local devnet the page prints the `npm run fund:wallet` command
for your wallet.

In a GitHub Codespace, forward the ports to your machine first:
`gh codespace ports forward 5173:5173 8088:8088 6300:6300 -c <codespace>`.

**Preprod:** put `VITE_BLOCKFROST_PROJECT_ID=<id>` in `ui/.env.local` (gitignored) for the
wallet-free pages. Anything in a browser bundle is public, so use a free, rate-limited key.
The browser wallet uses its own indexer setting.

A static host needs a rewrite of every path to `index.html` (the routes are History API paths).

## Checks

```bash
npm run typecheck -w @midnight-ntwrk/example-helikia-ui
npm run test:unit -w @midnight-ntwrk/example-helikia-ui   # includes the real circuits, in memory
npm run build -w @midnight-ntwrk/example-helikia-ui
```

## Verified so far

- Typecheck, 67 unit tests and the production build pass.
- In a browser on the local devnet, without a wallet: `/shop` loads the contract and the
  registered site, unlocks by itself when a pass for its session lands (proved with
  `npm run pass -- --session <the shop's session>`), and `/verify` confirms the pass.
- **With a real browser wallet on Preprod (1AM 6.4.20, 27 Nov):** `/shop` → `/wallet` → import
  `creds/dave.json` → prove with "Helikia proof relay" → 1AM balanced and signed → tx
  `000d3d0b…f57a21`; the shop unlocked by itself. Proof 50.6 s.
- Not verified: Lace (wallet creation hung in this environment) and the local devnet with a browser wallet.

## Proving modes

- **Wallet proves:** the wallet's own prover. 1AM's "Local" setting uploads the 235 MB key to its
  proof server with every proof.
- **Local proof server:** a proof server you run on this machine (`npm run proof:up`).
- **Helikia proof relay:** `npm run proof:relay` next to a proof server (port 6301). The browser
  sends only the proof's inputs; the relay adds the key from disk. It also submits the
  wallet-signed transaction through Blockfrost's Preprod node, because 1AM 6.4.20 submits to the
  decommissioned `rpc.preprod.midnight.network`. Start it with `BLOCKFROST_PROJECT_ID` set.
