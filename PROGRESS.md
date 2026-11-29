# Helikia — Progress

Nov 26, 2026 · Omolayo Temitayo Samuel

## Deadline and status

**Wave 3 closes Monday 30 November, 16:00 WAT (15:00 UTC).** Submit by **12:00 WAT** Monday; nothing gets built after Sunday night.

| Item | Status |
| --- | --- |
| Idea and name | Done: Helikia, private over-18 proof from a mobile ID |
| Architecture | Done: see `ARCHITECTURE.md` |
| AKINDO registration (Discord + Telegram IDs) | To do Thursday |
| Current gate | All gates passed; browser-wallet pass on Preprod verified (1AM, 27 Nov). Submitted to AKINDO Wave 3 on 29 Nov: public repo, live demo, video, deck. Nothing left for Wave 3 |

Rule for this file: tick a gate only with evidence (a command's output, a transaction hash, a screenshot) pasted under it.

## Hard gates

A gate is pass/fail. Don't start the next day's work until the gate passes or its fallback is taken.

| Gate | Due | Passes when | If it fails |
| --- | --- | --- | --- |
| **G1 Circuit** | Thu night | `compact compile` (0.36.1) succeeds on a circuit with `secp256r1EcdsaVerify` + `persistentHash<Bytes<L>>` at the real `Sig_structure` length; keys generate; one local proof finishes in under 3 minutes | Shrink L by moving to the compact fixed Helikia credential (P-256 over a short fixed record) and re-test the same night |
| **G2 Credential** | Thu night | A test issuer script outputs a fixed-length mdoc; an off-chain checker confirms the signature, `DIGEST_OFF`, `ID_OFF` and that SHA-256 of the item matches the MSO digest | Swap `@m-doc/core` for hand-built CBOR with `cbor-x`; if still stuck by Fri 12:00, take the compact credential fallback |
| **G3 Local end-to-end** | Fri night | On the local network: deploy, `addIssuer`, `registerSite`, `provePass` succeeds; second `provePass` with the same nullifier is refused; all trap tests in the simulator refuse as expected | Cut the event and the public checker; keep the pass and nullifier |
| **G4 Preprod** | Sat night | Contract deployed on Preprod; one real `provePass` transaction hash; shop page unlocks from it; checker page shows the pass without a wallet | Record the demo on the local network and say so in the README |

G1 is the project's biggest risk. If G1 and its fallback both fail on Thursday, stop and rethink the scope on Friday morning.

### Gate evidence

- G1: **PASSED 26 Nov** (Codespace, 4 vCPU / 16 GB).
  - `compact compile --skip-zk`: clean on the first try, with `secp256r1EcdsaVerify`, `persistentHash<Bytes<508>>`, point coordinates cast to `Bytes<32>`, and constant `slice<32>(msg, 98)` / `slice<26>(item, 74)`.
  - `npm run compile` (with keys): exit 0 in **111 s**, peak RAM about 3.2 GB. Prover keys: `provePass.prover` 235 MB, `addIssuer.prover` 29 MB, `registerSite.prover` 11 MB. The compiler prints no row count, so prover key size stands in for circuit size.
  - `npm run test:sim`: 17 passed (happy path plus every guard; see G3).
  - First local `provePass` proof (proof server 9.0.2, `npm run validate -- --keep-net`):
    ```
    HELIKIA_PROOF_SECONDS=61.2 TOTAL_SECONDS=78.7
    provePass: proof 61.2s; prove+submit 78.7s
    ```
    **61.2 s, under the 3-minute limit.** No fallback needed; SIG_LEN stays 508.
- G2: **PASSED 26 Nov** (Codespace, `examples/helikia`). Layout constants printed by `npm run issue` (identical for alice, bob, carol):
  ```
  ITEM_LEN     100
  TAIL_OFF     74
  TAIL_LEN     26
  SIG_LEN      508
  DIGEST_OFF   98
  itemTailHash 0bfd3b7ccce57f9d97940087596565dd37750461c94091d4459df4431301f85d
  ```
  `npm run test:issuer`: 14 passed, 1 skipped (the helikia.compact agreement check, which turns on once the G1 contract declares `sigStructure`). Covers exact 100-byte item bytes, tail hash, cbor-x decode of item / Sig_structure / MSO / COSE_Sign1 with key order, 20 random credentials with the same SIG_LEN and a single digest hit at DIGEST_OFF, WebCrypto ES256 cross-check, and the verifier traps.
  `npm run verify:cred`:
  ```
  ACCEPT  creds/alice.json
  ACCEPT  creds/bob.json
  ACCEPT  creds/carol.json
  REJECT  /tmp/g2/alice-tampered.json  (Item not signed by issuer)
  REJECT  /tmp/g2/rogue.json  (Untrusted issuer)
  REJECT  /tmp/g2/under18.json  (Not an over-18 item)
  ```
- G3: **PASSED 26 Nov** (local network). `npm run validate -- --keep-net`:
  ```
  ✓ issuer/layout.test.ts (15 tests)
  ✓ src/test/helikia.test.ts (3 tests) 150481ms
    ✓ deploys the contract 17457ms
    ✓ admin adds the demo issuer and registers the shop 52998ms
    ✓ holder proves over-18 for the shop; the session appears; a replay is refused 78816ms
  Tests  18 passed (18)
  ✔ validate passed
  ```
  Local contract: `de9831d182d42e05f49123f8bf98e92e7c01a226a0c16b09a4a7f94718c1395a`. The pass used the committed `creds/alice.json` and `issuer/ds.pub.json`, and `sessions[session] == shop` was read back from the indexer. A replay with the same credential, site and hour was refused (`Credential already used on this site this hour`).
  `npm run test:sim`: **17 passed, 0 failed.** The traps, each asserting its exact message: untrusted issuer (the witness refuses it, and with a lying path the circuit returns `Untrusted issuer`), path for another issuer, tampered item, `age_over_18 = false`, altered Sig_structure, swapped signature, replay, different site allowed, next hour allowed, reused session, unknown site, non-admin `addIssuer`/`registerSite`, epoch not started or over (sim block time), and privacy (Sig_structure, credential hash, signature, item and its salt, issuer X/Y, family_name and birth_date items, admin secret: none in public state).
  Scripts on a fresh local network (`/tmp/scripts-e2e.sh` in the Codespace), 26 Nov:
  ```
  ✔ helikia deployed to 'local' at 2105763659c2800beb29b2af3d3e0f5189aa861889b59d3284951a4cbaa94e2f (block 5)
  ✔ addIssuer in block 10 — proof 7.9s, total 24.4s        (again: "That issuer is already trusted.")
  ✔ registerSite in block 15 — proof 2.8s, total 19.8s      siteId ff0f0747…1ee6 (helikia-demo-wine-shop)
  ✔ provePass (alice) in block 29 — proof 62.2s, total 78.1s
  ✖ alice again: Credential already used on this site this hour
  ✔ provePass (bob) in block 43 — proof 54.1s, total 74.1s
  ✖ rogue issuer: Untrusted issuer (pre-checked, no proof paid for)
  ✖ under-18: Credential rejected off chain: Not an over-18 item
  status: issuers 1, sites 1, passes 2, sessions 2
  ```
  Browser app (`examples/helikia/ui`), 26 Nov: typecheck clean, `test:unit` **67 passed** (including the real circuits in memory with `creds/alice.json`), and the production build passes. In the browser pane on the local devnet (contract `d2558b6a…8f44`): `/shop` loaded the contract and registered site with no wallet; `npm run pass -- --cred creds/alice.json --session <the shop's session>` proved in 52.8 s (block 188), and the shop unlocked by itself ("Age verified"). `/verify` then showed "This session passed the 18+ check for Vinoteca (demo)", 2 passes. Not yet run: proving from `/wallet` with Lace or 1AM.
- G4: **PASSED 27 Nov** (Preprod, through Blockfrost; proof server 9.0.2 in the Codespace).
  - Contract: **`df8884a5f8144d22de2b1f7c964982e3228c7b5d4e6dca4ef5faa06525844d47`** (block 3594974; deploy tx id `007b7cce40bb109b17a26181c50fd81ecf1ad8bd6a9d7c82978a6a63cb3d72bad5`, tx hash `eee32dc758afa4bf6521901dd6d599e1c7d4a72ad9d84e8e59705da348fd1a9c`). Recorded in `examples/helikia/deployments/preprod.json`.
  - `addIssuer` tx id `007ceb90b77ed147ac6e2ed7627c164cc4022ca86c928366db743e90dd5f0b4420` (block 3594980, proof 9.6 s). `registerSite` tx id `00421920f903b170ea13e974c592c159d0a40ae0f8d77e5e86dba473be4529be44` (block 3594985, proof 3.4 s).
  - **Real pass (Alice):** `provePass` tx id **`00e3f2702c2ce326fcf3f436cb753cffa3c9b8b14464fdaa8c102cf15595c68d8e`** (block 3595001, proof 70.7 s, total 89.9 s), session `91548cb849f7e804d11fb4ac7cd0e9099c801c1aeb0fc653a6999be7950e008a`.
  - **Checker, no wallet:** `/verify?net=preprod&session=91548cb8…008a` in the browser read Preprod via Blockfrost and showed "This session passed the 18+ check for Vinoteca (demo)" (passes 1, issuers 1, sites 1).
  - **Shop unlocks from it:** `/shop?net=preprod` (locked, session `d3b1f463…064c`), then `npm run pass -- --cred creds/bob.json --session <that>` → `provePass` tx id `009245500999b32d84da6b760831ea28fad22f4b7e6df3a2172db97729e802db15` (block 3595072, proof 53.3 s); the page switched to "Age verified" by itself.
  - **Browser wallet (1AM 6.4.20) on Preprod, 27 Nov:** `/shop?net=preprod` (session `315cb795…aa80`) → `/wallet` → imported `creds/dave.json` → "Prove I'm 18 or over" with "Helikia proof relay" → 1AM balanced and signed → `provePass` tx id **`000d3d0bc2a6e3d4d516448972e2b2bd51ae101c18ec2b61013136b3eaf2f57a21`**; the shop switched to "Age verified" by itself; `npm run admin -- status` shows the session passed (passes 4). Relay log: `/check` 1.7 s, `/lookup` 15 KB, `/prove` 50.6 s, `/submit` in block 3.8 s. 1AM's DUST came from our sponsor wallet (`npm run sponsor:dust`, registration tx `00c4c945…5e283`).
  - **Hosted demo, 28 Nov:** https://helikia-ten.vercel.app (Vercel). `/verify` showed Dave's pass live; the live `/shop` (session `a48bed3d…38d0`) unlocked by itself after `npm run pass -- --cred creds/erin.json --session <that>` → `provePass` tx id `00c15504c2288a8e3efc1a34db7c7e2c256faf17b4f9592b5d96e2d9c2f015e244` (block 3609462, proof 61.9 s). 5 passes on the contract.

## Day-by-day plan

### Thursday 26 Nov — prove it can work

- [x] Register on AKINDO for Wave 3 (Discord and Telegram IDs)
- [x] Create the public GitHub repo `helikia`: Apache-2.0 licence, topic `midnightntwrk` (public 29 Nov)
- [x] Install Node 22, Docker, Compact toolchain 0.36.1; copy `midnight-examples` and scaffold `examples/helikia` (BUILD.md §2), in the Codespace; `npm run env:up` still to run
- [ ] Install the Midnight Expert and Kapa MCP plugins
- [ ] Create a Blockfrost account + Midnight Preprod project (BLOCKFROST_PROJECT_ID, needed Saturday)
- [x] Write `issuer/`: generate a P-256 issuer key, emit a fixed-length test mdoc, print `DIGEST_OFF`, `TAIL_OFF` (replaces `ID_OFF`, BUILD.md §0 #7), `ITEM_LEN`, `SIG_LEN` (**G2**)
- [x] Write the circuit (went straight to the full BUILD.md §5 contract); compile, generate keys, time one proof (**G1**)

### Friday 27 Nov — full contract, local

- [x] Add the issuer Merkle tree, site map, nullifier set, counter, admin commitment (`sessions` map instead of the `Misc` event, BUILD.md §0 #4)
- [x] Simulator tests: happy path plus each trap (untrusted issuer, tampered item, false value, altered MSO, replay, non-admin)
- [x] Witnesses from the stored mdoc (`contract/witnesses.ts` + `issuer/credential.ts parseCredential`); `provePass` through Midnight.js 5.0.1 in the devnet test. Scripts done: `npm run admin -- keygen|add-issuer|register-site|status`, `npm run pass -- --cred …`, admin secret in `.helikia/admin.json` via `src/keys.ts`
- [x] Deploy locally and run the whole flow (**G3**)

### Saturday 28 Nov — Preprod and the pages

Preprod checklist (all go in the gitignored repo-root `.env.preprod`, in the Codespace):
1. `BLOCKFROST_PROJECT_ID=` from a Blockfrost *Midnight Preprod* project.
2. `MIDNIGHT_PREPROD_ALICE_SEED=` from `npm run wallets:new` (repo root), then fund that address from the Preprod faucet.
3. `MIDNIGHT_PRIVATE_STATE_PASSWORD=` at least 16 chars, 3 of upper/lower/digit/symbol; keep it, it guards the deploy's signing key.
4. In `examples/helikia`: `npm run proof:up`, `npm run wait:dust`, `npm run deploy:preprod`, then `MIDNIGHT_NETWORK=preprod npm run admin -- add-issuer`, `... register-site`, `... npm run pass -- --cred creds/alice.json` (the G4 tx hash). Commit `deployments/preprod.json`.
5. Back up `examples/helikia/.helikia/admin.json` (the admin secret; a copy is on the laptop, gitignored).

- [x] Fund a wallet from the Preprod faucet; register DUST
- [x] Deploy to Preprod; record the contract address
- [x] `/wallet` page: import the test credential (ID card with redactions), "Prove I'm 18 or over", step progress with seconds. Real-wallet run still to do
- [x] `/shop` page: locked until a pass for its session appears (tested on local devnet)
- [x] `/verify` public checker: reads the `sessions` map from the indexer, no wallet (tested on local devnet)
- [x] One real pass on Preprod; save the transaction hash (**G4**)

### Sunday 29 Nov — make it judgeable

- [x] README: problem, demo link, contract address, transaction hashes, public/private table, trap counts, known limits, how to run
- [ ] Run Tell on the repo; fix what it flags; put the grade in the README
- [x] CI that runs the simulator tests on push (`.github/workflows/helikia.yml`, green)
- [x] Deck (problem, demo, how it works, who pays, roadmap, team)
- [ ] Stretch, only if everything above is ticked: device binding, then DUST sponsorship

### Monday 30 Nov — ship

- [x] Record the narrated demo video (3 minutes max): 1:58, https://youtu.be/OUB4yExVRM8
- [x] Submit on AKINDO by 12:00 WAT: submitted 29 Nov

## Submission checklist

The technical gate is automatic: missing any of these can disqualify the entry before a judge reads it.

- [x] Compact contract compiles with toolchain 0.36.1
- [x] Public GitHub repo with the `midnightntwrk` topic
- [x] Apache-2.0 `LICENSE` file at the root
- [x] README with setup, demo, contract address and limits
- [x] Pitch deck link: https://drive.google.com/file/d/19i59nlv5PPRSVrTN1-wsAzj3MV0JeqWK/view?usp=sharing
- [x] Demo video link (public or unlisted): https://youtu.be/OUB4yExVRM8
- [x] Progress description for this wave (what was built since the start of Wave 3)
- [x] Preprod contract address and at least one pass transaction hash in the submission text

## Risks and decisions

**Open risks**

| Risk | Likelihood | Mitigation |
| --- | --- | --- |
| P-256 + long SHA-256 circuit too slow or too big to prove | Medium | G1 on day one; compact-credential fallback; ThumbSeal already proves `secp256r1EcdsaVerify` on 0.36.1 |
| Transaction exceeds the 1,024-node limit | Low–medium | Measure at G3; split issuer check and pass into two circuits if needed |
| mdoc library won't produce fixed-length output | Medium | Hand-built CBOR via `cbor-x` |
| Preprod faucet or indexer down on Saturday | Low | Local-network demo, stated honestly in the README |
| Wallet SDK or Lace configuration eats hours | Medium | Use the SDK headless for the demo; set the indexer explicitly |

**Decisions made**

| Date | Decision | Why |
| --- | --- | --- |
| 26 Nov | Build Helikia (private over-18 proof from an ISO mdoc) | Uses Ledger 9's new P-256 verification for a gap Midnight's docs leave open; strongest Engineering score |
| 26 Nov | Fixed-length credential template | SHA-256 length is compile-time in Compact |
| 26 Nov | Holder binding and in-circuit expiry are stretch goals | Proving cost unknown until G1 |
| 26 Nov | Start from `midnight-examples`, not the RPS sample | The sample pins a compiler Midnight.js 5 refuses |
| 26 Nov | Build in a **GitHub Codespace** (4-core / 16 GB, `.devcontainer/`), not local WSL2 + Docker | Laptop has 19 GB free, not enough for WSL Ubuntu + Docker Desktop. Compact ships no Windows binary (only Linux/macOS). The Codespace gives Linux + Docker-in-Docker, so `env:up`, the proof server, devnet and Preprod deploy all run unchanged. Browser wallet reaches the proof server via `gh codespace ports forward 6300:6300` |
| 26 Nov | `SIG_LEN` = 508 bytes, not the ~330–420 BUILD.md estimated | The full ISO-shaped MSO (5 digests, device key, 3 dates) is 488 bytes. 508 + SHA padding = 9 blocks in-circuit. Keep it for G1. If proving is over 3 min, shrink the MSO (fewer digests first) per the G1 fallback |
| 26 Nov | Issuer secret `issuer/.keys/ds.json` lives in the Codespace, with a gitignored backup on the laptop | Losing it means the demo credentials no longer match a key you can sign more with |
| 26 Nov | Dropped `rotateAdmin` from the MVP | A `sealed` field can't be rewritten after the constructor (BUILD.md §5 note). Admin rotation is roadmap |
| 26 Nov | The honest `issuerPath` witness refuses an untrusted issuer itself; the circuit's `Untrusted issuer` / `Path is not for this issuer` guards are tested with lying witnesses | Clear error before proving, and every circuit guard still has a negative test with its exact message |
| 26 Nov | Added a `time` option to `src/test/sim.ts` (passes compact-runtime's `time`) | Lets the epoch guards (test 12) run in memory instead of only on devnet |
| 26 Nov | Ejected `examples/helikia/ui` from the new:ui generator (removed `new-ui.json`, `.template-files`, `verification.json`, its VERIFIED.md row) | The template gates every page behind a wallet connection, but `/shop` and `/verify` must work without one. One app, three routes, built on the template's wallet and provider code. CI's generic UI job no longer covers it: add a helikia UI step on Sunday |
| 26 Nov | Holder private state in memory, not persistent IndexedDB | No passphrase step in the demo. The credential lives only in that tab and is gone when it closes |
| 26 Nov | First Preprod deploy attempt failed: wallet sync timed out at 150 min (`MIDNIGHT_SYNC_TIMEOUT_MS`) with shielded and unshielded synced but DUST not, so no wallet state was saved | A fresh wallet replays about 2.1M shielded entries through Blockfrost (~150/s). Next: rerun with a longer timeout (e.g. 6 h), keep the Codespace awake (it stops after 30 idle min), and check DUST progress at debug level |
| 27 Nov | Preprod wallets start their DUST sync at the Ledger 9 fork (cursor 1857961, version 2001100), supplied in `src/wallet.ts` | The SDK's fork search gets 30 s with no retries and never finishes through Blockfrost, so a fresh wallet replayed ~2.1M DUST events (~14 h; the first attempt timed out). The same search with retries found the cursor in 6 min; the fixed run synced in 37 min |
| 27 Nov | Proof relay (`scripts/proof-relay.ts` + `src/proof-relay.ts`, UI mode "Helikia proof relay") | `httpClientProofProvider` uploads the 235 MB provePass key with every proof; from a home connection to the Codespace that is ~35 min and hits the client's 5-min timeout. The relay sits next to the proof server, attaches the key from disk, and the browser sends only the per-proof inputs: a browser proof took 50.6 s. Trade-off stated in the UI: like any prover, the relay sees the private inputs |
| 27 Nov | The relay also submits wallet-signed transactions (`/submit`, via Blockfrost's preprod node) | 1AM 6.4.20 submits to `rpc.preprod.midnight.network`, which answers HTTP 410 ENDPOINT_DECOMMISSIONED, and its node URL can't be edited. 1AM still balances and signs; a finished transaction is public anyway |
| 27 Nov | 1AM's DUST sponsored by our script wallets (`npm run sponsor:dust`: Alice → 3000 NIGHT → Bob, registered with 1AM's DUST address as receiver) | 1AM's own "Generate DUST" always failed for the same dead-node reason |
| 28 Nov | Hosted demo on Vercel: shop and checker only, reads through a read-only function that holds the Blockfrost key | Judges can open a real link that reads Preprod. The key stays server-side. Proving isn't hosted: it needs a wallet with DUST plus an always-on prover; the wallet page says so and points to the video |
| 28 Nov | Landing page at `/` (the shop moved to `/shop`): the credential card as the hero object, its fields redacting on scroll (auto-play on narrow screens) until only “Over 18: Yes” is lit; a live strip read from Preprod; four steps with real screens; today vs Helikia | Judges and users landed mid-story on the demo shop. Patterns taken from atto, nutus, shamar and redline (one hero object that is the idea, plain-pain headline, live proof in mono, real UI in place of description), not their visuals |
| 28 Nov | Full visual redesign in a six-swatch gold colourway (#2B1D00 #4A3200 #7A5200 #B78400 #F5D76A #FFF3C2, plus a #0B0800 ground); Inter Tight, Instrument Serif, JetBrains Mono. Landing: graded film hero with staggered words and live stats, a pinned licence that redacts down to an 18+ seal, today vs Helikia, a drawn route with a clock, a fitted wordmark. Shop and checker are cream paper (the checker shows a certificate), the wallet stays dark. One rAF loop drives Lenis and every scroll section (gsap, @gsap/react, lenis added to the UI only) | The first design read as generic. Checked: contrast ≥4.9:1 for every text pair in use (AA), no sideways scroll at 390/768/1280/1920, reduced motion stops the film and the word animation, visible focus on every tab stop, 68 UI tests, production build. Deployed to helikia-ten.vercel.app (commit 4a2ea01) |
| 29 Nov | Repo made public as a fresh `Sam-Rytech/helikia` with rewritten history; the old repo was renamed `helikia-private` and kept private | 24 commits from 26 Nov carried a personal email; they were rewritten to the GitHub no-reply address (files identical, commit ids changed). A rewrite in place couldn't reach Dependabot's PR #1, which GitHub keeps permanently, so the public repo starts clean. Checked first: no secret value (Blockfrost key, wallet seeds, private-state password, admin secret, issuer key) appears anywhere in history |

Add a row here every time a gate fails or scope changes.
