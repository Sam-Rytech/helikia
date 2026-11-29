# Helikia

**Prove you're 18 or over without showing your ID.**

Helikia (Ancient Greek ἡλικία, "age, time of life") lets a person prove "I am over 18" to a
website from the signed mobile ID on their phone. The site learns one bit. The proof checks
the issuer's real ECDSA P-256 signature inside a zero-knowledge circuit on Midnight
(Ledger 9), so the issuer doesn't have to change anything.

Built for the Midnight Buildathon (AKINDO), Wave 3.

> **Test credentials only.** The credentials here are ISO 18013-5-shaped test mdocs signed by
> our own test issuer key. No real person's data is used anywhere.

## The problem

Sites that must check age today ask for a photo of your ID, and those piles of IDs leak:
Discord disclosed in October 2025 that about 70,000 users' ID photos may have been exposed
through a vendor ([TechCrunch](https://techcrunch.com/2025/10/09/discord-suffers-data-breach-impacting-at-least-70000-users/)).
Age-verification rules are arriving at the same time
([European Commission, April 2026](https://commission.europa.eu/news-and-media/news/commission-urges-fast-rollout-age-verification-app-2026-04-29_en)).

The credential that could replace the upload is already on phones: a mobile ID (ISO 18013-5
"mdoc") is a set of salted attribute hashes signed by the issuer with ECDSA P-256. Ledger 9
added `secp256r1EcdsaVerify` to Compact, so Midnight can now check that signature inside a
proof.

## Demo

| | |
|---|---|
| **Live demo** | **https://helikia-ten.vercel.app**: the shop and the checker run live against Preprod (no wallet needed). Proving needs a Midnight wallet with DUST and a nearby prover, so it isn't available on the hosted site; it's shown in the video and runs locally (below) |
| Preprod contract | `df8884a5f8144d22de2b1f7c964982e3228c7b5d4e6dca4ef5faa06525844d47` (block 3594974) |
| A real pass on Preprod | `provePass` tx id `00e3f2702c2ce326fcf3f436cb753cffa3c9b8b14464fdaa8c102cf15595c68d8e` (block 3595001; proof 70.7 s) |
| A pass from a browser wallet | 1AM on Preprod, through `/wallet`: `provePass` tx id `000d3d0bc2a6e3d4d516448972e2b2bd51ae101c18ec2b61013136b3eaf2f57a21` (proof 50.6 s); the shop unlocked by itself |
| Check it yourself | [the browser-wallet pass in the public checker](https://helikia-ten.vercel.app/verify?net=preprod&session=315cb7959ee11736a842ae753325788be6b8154fac0dedce460832080da3aa80): no wallet needed |
| Video | https://youtu.be/OUB4yExVRM8 (1:58, narrated) |
| Deck | https://drive.google.com/file/d/19i59nlv5PPRSVrTN1-wsAzj3MV0JeqWK/view?usp=sharing |

| Wallet | Shop, after the pass | Public checker (Preprod) |
|---|---|---|
| ![Wallet page: credential with every field redacted except Over 18: Yes](docs/screenshots/1-wallet.jpg) | ![Shop: Age verified, checkout unlocked](docs/screenshots/2-shop-verified.jpg) | ![Checker: this session passed the 18+ check](docs/screenshots/3-checker-preprod.jpg) |

The browser app has three pages (`examples/helikia/ui`):

- **`/shop`** — Vinoteca, a demo wine shop. Checkout is locked until a pass for this
  browser's session lands on chain. No wallet needed: the shop only reads public state.
- **`/wallet`** — the holder. Import a test credential (it stays in that browser tab), see it
  as an ID card with everything but "Over 18" redacted, and prove for the shop that asked.
- **`/verify`** — anyone can check a session's pass straight from a Midnight indexer, with no
  wallet and no Helikia server in between.

## How it works

```mermaid
flowchart LR
    I["Test issuer<br/>signs an ISO 18013-5-shaped mdoc<br/>with ECDSA P-256"] -- creds/*.json --> W["Holder (/wallet)<br/>credential stays in the tab"]
    W -- "witnesses, local" --> P["Proof built on the holder's side"]
    P -- "proof + tx" --> C["helikia.compact<br/>5 checks in one proof"]
    C -- "sessions[session] = site" --> M["Shop (/shop)<br/>unlocks checkout"]
    C -- "indexer read" --> V["Checker (/verify)<br/>no wallet"]
```

`provePass(siteId, sessionId, epoch)` checks, inside one proof
([`contract/helikia.compact`](examples/helikia/contract/helikia.compact)):

1. **The issuer's signature.** SHA-256 of the exact COSE `Sig_structure` bytes (508 bytes),
   then `secp256r1EcdsaVerify` against the issuer's P-256 key.
2. **The issuer is trusted.** Its key's leaf is in the admin's Merkle tree of Document Signer
   keys, proven without revealing which issuer.
3. **The issuer signed this item.** SHA-256 of the `age_over_18` IssuerSignedItem equals the
   digest at a fixed offset inside the signed MSO.
4. **The item says true.** SHA-256 of the item's last 26 bytes equals a public constant set at
   deploy (`6b "age_over_18" 6c "elementValue" f5`).
5. **Once per site per hour.** A nullifier from the credential hash, the site and the hour;
   the hour is bound to block time.

Then `sessions[sessionId] = siteId`, which is what the shop polls.

## What is public, what stays private

| Data | Where it lives | Who sees it |
|---|---|---|
| Name, birth date, document, signature | Holder's browser tab only | Nobody else |
| Which issuer signed the credential | A witness and a Merkle path | Nobody; the chain sees "a trusted issuer" |
| Site id, session id, the hour | Public transaction and ledger | Everyone, by design: the shop needs them |
| Nullifier | Public set | Everyone; it links passes only within one site and one hour |
| "Over 18 for this site" | Implied by a successful pass | Everyone |

`SPEC.md` lists every privacy invariant, and the simulator test asserts that none of these
secrets appear anywhere in public state: the Sig_structure, the credential hash, the
signature, the age item and its salt, the issuer key, the name and birth-date items, and the
admin secret.

## Tests

| Suite | Where | Result |
|---|---|---|
| Contract, in memory | `examples/helikia/src/test/helikia.sim.test.ts` | 17 passed: the happy path, every `assert` with its exact message (untrusted issuer, wrong Merkle path, tampered item, `age_over_18 = false`, altered signed bytes, swapped signature, replay, reused session, unknown site, non-admin, epoch not started / over), and the privacy invariants |
| Credential layout | `examples/helikia/issuer/layout.test.ts` | 15 passed: byte-exact item, 20 random credentials share one layout, `cbor-x` decodes everything, a WebCrypto cross-check of each ES256 signature, the off-chain verifier's traps, and the contract's constants match the issuer's |
| Local network, end to end | `examples/helikia/src/test/helikia.test.ts` | 3 passed: deploy, add issuer, register site, a real `provePass` proof (61.2 s), session read back from the indexer, replay refused |
| Browser app | `examples/helikia/ui/src/__tests__` | 67 passed, including the real circuits in memory with the demo credential |

## Run it

Needs Linux or macOS (or a GitHub Codespace: this repo has a `.devcontainer`), Node 22, npm 11
and Docker. From `examples/helikia`:

```bash
npm install                                  # from the repo root
npm run compile                              # Compact 0.36.1, with proving keys
npm run test:sim                             # in-memory contract tests, seconds
npm run test:issuer                          # credential layout tests
npm run env:up && npm run wait:dust          # local Midnight network (Docker)
npm run deploy
npm run admin -- add-issuer
npm run admin -- register-site
npm run pass -- --cred creds/alice.json      # a real pass from the command line
cd ui && npm run dev                         # http://localhost:5173/shop
```

New test credentials: `npm run issue -- --name dave --out creds/dave.json`.

**Hosted demo (Vercel).** `examples/helikia/ui/scripts/build-hosted.sh` builds the site into
`ui/.hosted`: Preprod reads go through the site's own read-only function
(`ui/vercel/api/preprod-indexer.js`), so the Blockfrost key stays in the Vercel project's
`BLOCKFROST_PROJECT_ID` setting and never ships in the page, and the 235 MB proving keys are
left out. Then `cd ui/.hosted && vercel deploy --prod`.

**Proving from the browser.** Run `npm run proof:up` and `npm run proof:relay` (with
`BLOCKFROST_PROJECT_ID` set) next to the app, and choose "Helikia proof relay" under Proof
settings on `/wallet`.

## Honest limits

- **No holder binding yet.** A copied credential file works. The fix is device binding: a
  second P-256 signature from the MSO's device key over a contract challenge.
- **Expiry is checked off chain only** (wallet page and CLI), not in the circuit.
- **Trust is in raw Document Signer keys** on an admin-managed list, not an IACA certificate
  chain (`x5chain` isn't carried or checked).
- **One credential template.** The circuit fixes the byte layout (508-byte Sig_structure,
  digest at offset 98). Real issuers' mdocs differ in length, so supporting them means one
  circuit per template.
- **One pass per credential, per site, per hour.**
- **Session ids are bearer values:** whoever proves first for a session claims it. That's
  fine because the shop hands its session id only to its own customer's browser.
- **The admin key can't be rotated** (`adminPk` is sealed).
- **Proving needs a nearby prover.** A proof takes about a minute to compute, but the standard
  client uploads the 235 MB proving key with every proof. With a proof server on the user's
  machine that's instant; from far away it isn't. The demo uses a small relay next to the proof
  server (`npm run proof:relay`) that adds the key itself. Like any prover, it sees the
  credential's private inputs, so run it only where you'd run your own proof server.

## Repository

- [`examples/helikia/`](examples/helikia) — the contract, witnesses, test issuer, scripts, tests and browser app
- [`ARCHITECTURE.md`](ARCHITECTURE.md), [`BUILD.md`](BUILD.md) — design and build spec
- [`PROGRESS.md`](PROGRESS.md) — gates, evidence and decisions

Built on [midnightntwrk/midnight-examples](https://github.com/midnightntwrk/midnight-examples)
(Apache-2.0); its original README is in `docs/midnight-examples-README.md`. Licensed Apache-2.0.
