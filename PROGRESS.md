# Helikia — Progress

Nov 26, 2026 · Omolayo Temitayo Samuel

## Deadline and status

**Wave 3 closes Monday 30 November, 16:00 WAT (15:00 UTC).** Submit by **12:00 WAT** Monday; nothing gets built after Sunday night.

| Item | Status |
| --- | --- |
| Idea and name | Done: Helikia, private over-18 proof from a mobile ID |
| Architecture | Done: see `ARCHITECTURE.md` |
| AKINDO registration (Discord + Telegram IDs) | To do Thursday |
| Current gate | G1: does the P-256 + SHA-256 circuit compile and prove (G2 passed 26 Nov) |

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

- G1:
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
- G3:
- G4:

## Day-by-day plan

### Thursday 26 Nov — prove it can work

- [ ] Register on AKINDO for Wave 3 (Discord and Telegram IDs)
- [ ] Create the public GitHub repo `helikia`: Apache-2.0 licence, topic `midnightntwrk`, empty README
- [x] Install Node 22, Docker, Compact toolchain 0.36.1; copy `midnight-examples` and scaffold `examples/helikia` (BUILD.md §2), in the Codespace; `npm run env:up` still to run
- [ ] Install the Midnight Expert and Kapa MCP plugins
- [ ] Create a Blockfrost account + Midnight Preprod project (BLOCKFROST_PROJECT_ID, needed Saturday)
- [x] Write `issuer/`: generate a P-256 issuer key, emit a fixed-length test mdoc, print `DIGEST_OFF`, `TAIL_OFF` (replaces `ID_OFF`, BUILD.md §0 #7), `ITEM_LEN`, `SIG_LEN` (**G2**)
- [ ] Write the minimal circuit: signature check + item digest check only; compile, generate keys, time one proof (**G1**)

### Friday 27 Nov — full contract, local

- [ ] Add the issuer Merkle tree, site map, nullifier set, counter, `Misc` pass event, admin commitment
- [ ] Simulator tests: happy path plus each trap (untrusted issuer, tampered item, false value, altered MSO, replay, non-admin)
- [ ] `prover/`: build witnesses from the stored mdoc; call `provePass` through Midnight.js 5.0.1
- [ ] Deploy locally and run the whole flow (**G3**)

### Saturday 28 Nov — Preprod and the pages

- [ ] Fund a wallet from the Preprod faucet; register DUST
- [ ] Deploy to Preprod; record the contract address
- [ ] `wallet/` page: import the test credential, "Verify age" button
- [ ] `merchant/` shop page: locked until a pass for its site ID appears
- [ ] `verify/` public checker: reads passes from the indexer with an explicit offset, no wallet
- [ ] One real pass on Preprod; save the transaction hash (**G4**)

### Sunday 29 Nov — make it judgeable

- [ ] README: problem, demo link, contract address, transaction hashes, public/private table, trap counts, known limits, how to run
- [ ] Run Tell on the repo; fix what it flags; put the grade in the README
- [ ] CI that runs the simulator tests on push
- [ ] Deck (problem, demo, how it works, who pays, roadmap, team)
- [ ] Stretch, only if everything above is ticked: device binding, then DUST sponsorship

### Monday 30 Nov — ship

- [ ] Record the narrated demo video (3 minutes max) before 10:00
- [ ] Submit on AKINDO by 12:00 WAT; check the submission page renders all links

## Submission checklist

The technical gate is automatic: missing any of these can disqualify the entry before a judge reads it.

- [ ] Compact contract compiles with toolchain 0.36.1
- [ ] Public GitHub repo with the `midnightntwrk` topic
- [ ] Apache-2.0 `LICENSE` file at the root
- [ ] README with setup, demo, contract address and limits
- [ ] Pitch deck link
- [ ] Demo video link (public or unlisted)
- [ ] Progress description for this wave (what was built since the start of Wave 3)
- [ ] Preprod contract address and at least one pass transaction hash in the submission text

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

Add a row here every time a gate fails or scope changes.
