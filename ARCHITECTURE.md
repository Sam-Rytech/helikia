# Helikia — Architecture

Nov 26, 2026 · Omolayo Temitayo Samuel

> **Build note:** `BUILD.md` was written after checking every API against the compiler and the official examples. Where it differs from this file (npm not yarn, Blockfrost key for Preprod, session map instead of events, epoch bound to block time, issuer leaf from point coordinates, tail-hash item check), **BUILD.md wins**. See its section 0.

Helikia (Ancient Greek ἡλικία, "age, time of life") lets a person prove "I am over 18" to a website using the signed mobile ID already on their phone. The site learns one bit; Midnight records an unlinkable pass. Target: Midnight Buildathon Wave 3, deadline Mon 30 Nov 2026, 16:00 WAT.

## Problem and evidence

Sites that must check age today collect ID photos, and those piles leak. Helikia replaces the upload with a proof checked against the issuer's own signature.

- **Uploads leak.** Discord disclosed in Oct 2025 that about 70,000 users' government ID photos may have been exposed through a vendor used for age appeals ([TechCrunch](https://techcrunch.com/2025/10/09/discord-suffers-data-breach-impacting-at-least-70000-users/)).
- **Regulation is arriving.** The European Commission is urging member states to make the EU age-verification app available by end of 2026 ([European Commission, 29 Apr 2026](https://commission.europa.eu/news-and-media/news/commission-urges-fast-rollout-age-verification-app-2026-04-29_en)).
- **The credential already exists on phones.** Mobile IDs follow ISO 18013-5 (mdoc): an issuer signs a Mobile Security Object (MSO) with ECDSA P-256 over salted SHA-256 hashes of each attribute. India publishes an Aadhaar mdoc profile using the same structure ([UIDAI](https://docs.uidai.gov.in/readme/verifiable-credential-specifications/iso-18013-5-aadhaar-mdoc-specs)). Browsers can now request mdocs through the Digital Credentials API (Chrome 141, Safari 26).

**Why Midnight, and why now**

- Midnight's docs say a Compact contract cannot verify outside proofs; the official workaround is a trusted party re-signing data on Midnight's Jubjub curve. Real ID issuers will not do that.
- Midnight's own credential library checks only Jubjub Schnorr signatures and does not compile on Ledger 9 toolchains; `did:midnight` is Ledger 8 only; Midnight Passport runs only on Stagenet.
- Ledger 9 (Nov 2026) shipped `secp256r1EcdsaVerify`, verified in the compiler source against Wycheproof P-256 test vectors. Helikia verifies the issuer's real P-256 signature inside the proof, so no issuer integration is needed.
- No Wave 1–3 entry does this; the closest is Kola ID (reusable KYC attestations).

## How it works

```mermaid
flowchart LR
    I["Test issuer<br/>signs the mdoc with P-256<br/>(fixed-length template)"] -- mdoc --> W["Holder wallet page<br/>keeps the mdoc in the browser only"]
    W -- asks --> P["Prover + proof server<br/>builds private witnesses<br/>on the holder's machine"]
    P -- "proof + transaction" --> C["helikia.compact<br/>checks signature, issuer,<br/>item, nullifier; emits pass"]
    C -- event --> M["Merchant shop<br/>sees only: over 18<br/>for its own site ID"]
    C -- "indexer read" --> V["Public checker<br/>reads the pass from the indexer,<br/>no wallet"]
```

**Never leaves the phone:** name, birth date, ID number, photo, which issuer signed.

The credential and the proof inputs stay on the holder's machine; the chain and the shop see only a site ID, an epoch, a nullifier and the fact that the proof passed.

## Components

Six parts in one monorepo; only the contract and the prover are new cryptography, the rest is thin glue.

| Component | What it does | Tech |
| --- | --- | --- |
| `issuer/` — test issuer | Creates a test trust root and Document Signer (DS) key (P-256), issues mdocs with a fixed template (`org.iso.18013.5.1`, `age_over_18`, `age_over_21`, birth date, validity). Asserts every issued MSO has the same byte length. | Node 22, `@m-doc/core` (fallback: hand-built CBOR with `cbor-x`) |
| `wallet/` — holder page | Imports a test mdoc (QR or file), keeps it in the browser, shows "Prove I'm 18+" when a site asks. | React + Vite |
| `prover/` — proof builder | Extracts the fixed-length byte slices from the mdoc, builds witnesses, calls the local proof server, submits the transaction. | Midnight.js 5.0.1, proof server 9.0.2 |
| `contract/` — `helikia.compact` | Verifies the issuer signature and the age item in-circuit, checks the issuer is trusted, records a per-site nullifier, emits a pass event. | Compact 0.36.1 (language 0.28) |
| `merchant/` — demo shop | Fictional online wine shop. "Verify age with Helikia" button; unlocks checkout when a pass for its site ID lands. Sees only ✓. | React + Vite |
| `verify/` — public checker | Paste a transaction hash; reads the pass straight from the Midnight indexer. No wallet, no trust in Helikia's servers. | Static page + indexer GraphQL |

**Fees:** Wave 3 uses a Preprod wallet (1AM or Lace) for the demo. DUST sponsorship follows Midnight's documented guide and is a stretch goal, so a holder with no DUST can still prove.

## Contract design (`helikia.compact`)

One contract, four circuits. The core circuit `provePass` does all the cryptography; the rest is admin and bookkeeping.

**Ledger state (public)**

| Field | Type | Holds |
| --- | --- | --- |
| `adminCommit` | `Bytes<32>` | Hash of the admin's secret (authorization never uses `ownPublicKey()`, per Midnight's security guide) |
| `issuers` | `MerkleTree<8, Bytes<32>>` | Hashes of trusted Document Signer public keys (up to 256) |
| `sites` | `Map<Bytes<32>, Uint<8>>` | Site ID → minimum age (18 or 21) |
| `nullifiers` | `Set<Bytes<32>>` | One entry per credential, per site, per epoch |
| `passes` | `Counter` | Total passes issued (public stat) |

**Circuits**

1. `addIssuer(pkHash)` — admin only; inserts a trusted DS key hash.
2. `registerSite(siteId, minAge)` — admin only.
3. `provePass(siteId, epoch)` — anyone; the core proof (steps below).
4. `rotateAdmin(newCommit)` — admin only.

**`provePass` steps, all inside one proof**

1. Read witnesses: the COSE `Sig_structure` bytes (fixed length `SIG_LEN`), the issuer signature `(r, s)`, the DS public key, its Merkle path, the `age_over_18` IssuerSignedItem bytes (fixed length `ITEM_LEN`).
2. `h = persistentHash<Bytes<SIG_LEN>>(sigStructure)` (standard SHA-256), then `assert(secp256r1EcdsaVerify(h, sig, dsKey))`.
3. `assert(issuers.checkRoot(merkleTreePathRoot(path)))` with the leaf `persistentHash(dsKey)` — proves the issuer is trusted without saying which one.
4. `d = persistentHash<Bytes<ITEM_LEN>>(item)`; `assert(slice<32>(sigStructure, DIGEST_OFF) == d)` — the issuer signed this exact item.
5. `assert(slice<11>(item, ID_OFF) == pad(11, "age_over_18"))` and the value byte is CBOR `true` (0xF5).
6. `nul = persistentHash([pad(32, "helikia:nul"), h, siteId, epoch])`; assert not in `nullifiers`; insert it.
7. `passes.increment(1)`; `emit(Misc { name: pad(32, "helikia.pass"), payload: disclose(serialize<…, 256>([siteId, nul, epoch])) })`.

All offsets (`DIGEST_OFF`, `ID_OFF`) are compile-time constants: Compact's `slice<k>(e, i)` only accepts constant indices, which the fixed template guarantees.

**What is public and what stays private**

| Data | Where it lives | Visible to |
| --- | --- | --- |
| Name, birth date, document number, photo | Holder's browser only | Nobody |
| The mdoc and its issuer signature | Witness (private) | Nobody |
| Which issuer (state/country) signed it | Witness + Merkle path | Nobody; the chain sees only "a trusted issuer" |
| Site ID, epoch | Public transaction | Everyone (by design) |
| Nullifier | Public set + event | Everyone; unlinkable across sites and epochs |
| "Over 18 for this site" | Public, implied by a successful transaction | Everyone |

**Every `disclose()` is justified:** only `siteId`, `epoch`, the nullifier and the event payload are disclosed. Run Tell (a Wave 2 winner's leak scanner) on the contract and publish its grade in the README.

## Credential format and the fixed-length design

Compact's SHA-256 (`persistentHash<Bytes<N>>`) hashes exactly N bytes, with N fixed at compile time; the compiler's own tests export one circuit per length. Helikia therefore uses a fixed mdoc template so every credential has the same byte layout.

**What gets hashed and signed (ISO 18013-5, as used by Helikia)**

- Each attribute is an `IssuerSignedItem` CBOR map: `digestID`, `random` (salt), `elementIdentifier`, `elementValue`. Its digest is SHA-256 over the tag-24-wrapped item bytes.
- The Mobile Security Object (MSO) lists every attribute digest under `valueDigests`, plus the holder's `deviceKey` and a `validityInfo` window.
- The issuer signs the MSO with COSE_Sign1 / ES256. The signed message is `Sig_structure = ["Signature1", protected, external_aad, payload]`; the circuit hashes that exact byte string.

**Template rules that keep lengths fixed**

| Rule | Why |
| --- | --- |
| Same attribute set in the same order for every credential | Same number of digests in the MSO |
| `digestID` values from a fixed range (e.g. 1–23) | CBOR encodes them in one byte |
| 32-byte `random` salt, always | Same item length |
| Dates as fixed-width strings | Same validity block length |
| P-256 device key, uncompressed x and y | Same key block length |

The issuer script asserts that every issued `Sig_structure` and `age_over_18` item has the expected length and that the digest sits at `DIGEST_OFF`. A credential that breaks the template is rejected before it reaches the prover.

**Gate to confirm on day 1:** that `@m-doc/core` lets us fix digest IDs and salt size. If not, the issuer builds the CBOR directly with `cbor-x`; the format stays ISO-shaped.

**Real wallets later:** real issuers vary these lengths. Supporting them means one circuit per length bucket, or an issuer-specific template. That is a roadmap item, and the README says so.

## Stack, version pins and gotchas

All three Midnight networks run Ledger 9 since November 2026; anything older cannot deploy. Pin exactly these versions ([Ledger 9 release notes](https://docs.midnight.network/relnotes/ledger-9)).

| Component | Version |
| --- | --- |
| Compact toolchain | 0.36.1 (`pragma language_version >= 0.28.0`) |
| Compact runtime | 0.21.0 |
| Midnight.js / testkit-js | 5.0.1 (ESM only) |
| Wallet SDK | 2.0.1 |
| Compact.js | 3.0.2 |
| On-chain runtime | 4.0.2 |
| Proof server | 9.0.2 |
| Indexer | 4.4.101 |
| Node.js | 22 or newer; Docker for the local network |

**Gotchas that each cost a day if found late**

- **Don't start from the buildathon's sample app.** The RPS sample pins compactc 0.30.0, which Midnight.js 5 refuses (`EraMismatchError`). Start from `midnightntwrk/midnight-examples` (`npm run env:up` from the example folder for a local network); `midnight-local-dev` is archived.
- **The stdlib reference page is stale.** `secp256r1EcdsaVerify`, `Secp256r1EcdsaSignature` and `Secp256r1Point` exist in the compiler (since dev build 0.34.111) even though the docs page omits them.
- **SHA-256 length is compile-time.** See the fixed-length design above.
- **Slices need constant offsets.** `slice<k>(e, i)` rejects runtime indices.
- **Events take one custom type.** Use `Misc { name: Bytes<32>, payload: Bytes<256> }` with `serialize<T, 256>`; it cannot be emitted from the constructor.
- **Never authorize with `ownPublicKey()`.** It is prover-supplied; use a secret-hash commitment.
- **`kernel.caller()` fails for top-level user calls.** Don't use it.
- **Indexer subscriptions:** without an explicit offset they deliver only new actions, not history. Pass an offset in the public checker.
- **Wallet indexers:** Lace's old default indexer answers 410; set the Preprod indexer explicitly in the wallet.
- **Faucet:** Preprod tNIGHT comes from the [Preprod faucet](https://midnight-tmnight-preprod.nethermind.dev/); register the DUST address again after the Ledger 9 upgrade.
- **Use Midnight Expert for Compact.** Midnight's DevRel said generic AI models get Compact wrong; install the Kapa MCP and Midnight Expert plugins before writing contract code.

## Threat model and honest limits

Helikia proves "a trusted issuer signed an over-18 attribute in this credential". It does not prove the person holding the phone is that credential's owner unless device binding is on.

**Attacks the contract refuses (the trap suite)**

| Trap | Refused by |
| --- | --- |
| Credential signed by an untrusted key | Merkle check on `issuers` |
| Valid signature, tampered `age_over_18` item | Item digest not found at `DIGEST_OFF` |
| `age_over_18: false` item | Value byte check |
| Altered MSO bytes | ECDSA verification fails |
| Same credential used twice on one site in one epoch | Nullifier already in set |
| Admin action without the admin secret | `adminCommit` check |

Each trap is a simulator test that asserts the exact refusal; the README prints the count (target: every trap refused, zero false passes).

**Known limits, stated in the README**

- **No holder binding in the MVP.** A stolen credential file could be used. The fix is device binding: verify a second P-256 signature from the MSO's `deviceKey` over a contract challenge. It's a stretch goal if proving time allows.
- **Expiry isn't checked in-circuit in the MVP.** The prover refuses expired credentials off-chain; in-circuit checks against block time come next.
- **Test credentials only.** Real Apple/Google wallet credentials need verifier registration and length buckets.
- **Trust list is admin-managed.** Production would track official IACA/VICAL issuer lists.
- **A credential's passes are linkable only within one site and one epoch**, by design; different sites see unrelated nullifiers.
- **Proving cost is unmeasured until day 1.** One P-256 verification plus SHA-256 over the `Sig_structure` is the heaviest part.

## Rubric mapping

Engineering carries 40% and is where Helikia is strongest; Business is 5% but is the judge's stated Wave 3 focus, so it gets a real customer story.

| Criterion (weight) | How Helikia scores |
| --- | --- |
| Engineering & Implementation (40%) | Real issuer ECDSA P-256 verified in-circuit, SHA-256, Merkle trust list, nullifiers, events; compiles on 0.36.1; justified `disclose()`; Tell grade in README |
| Quality Assurance (15%) | Simulator tests for every circuit and every trap; counts published; CI on push |
| Product & Vision (15%) | Live regulatory driver (EU age-verification app, UK and US age laws); uses Midnight's core capability; roadmap to real wallets |
| User Experience (15%) | 10-second demo: tap "Verify age", shop unlocks; wallet page and shop wired to the Preprod contract; not dark-themed |
| Communication (10%) | Narrated video, deck with team and ask, public/private table |
| Business (5%) | Who pays: age-gated merchants per verification; one merchant quote if obtainable |

**What past winners did that Helikia copies:** a dated legal driver, evidence you can click (contract address, transaction hashes, a no-wallet checker), honest limits, and test counts.

## Sources

- [Midnight Ledger 9 release notes](https://docs.midnight.network/relnotes/ledger-9) — networks, version pins, upgrade issues
- [Midnight docs](https://docs.midnight.network/) — Compact reference, ledger types, security guide, identity concept page
- [Compact compiler source](https://github.com/LFDT-Minokawa/compact) — `secp256r1EcdsaVerify`, Wycheproof tests, SHA-256 length tests, event types
- [midnight-examples](https://github.com/midnightntwrk/midnight-examples) — starting template and local network
- [UIDAI Aadhaar mdoc specification](https://docs.uidai.gov.in/readme/verifiable-credential-specifications/iso-18013-5-aadhaar-mdoc-specs)
- [@m-doc/core](https://socket.dev/npm/package/@m-doc/core) — mdoc issuance library
- [Chrome Digital Credentials API](https://developer.chrome.com/blog/digital-credentials-api-shipped)
- [European Commission on the age-verification app](https://commission.europa.eu/news-and-media/news/commission-urges-fast-rollout-age-verification-app-2026-04-29_en)
- [TechCrunch on the Discord ID breach](https://techcrunch.com/2025/10/09/discord-suffers-data-breach-impacting-at-least-70000-users/)
