# SPEC — Helikia

<!--
The design card for this example (generation flow step 1, docs/generation-flow.md).
Write it before any Compact: a human reviews this design, not the code.
Keep every heading. Write "None." under a heading that doesn't apply.
Once the code exists, this file and the code must agree: update this file in the
same change as the code.
-->

## Purpose

A holder proves "I am over 18" to a merchant site from an ISO 18013-5-shaped
mobile ID credential. The issuer's ECDSA P-256 signature, the trust list, the
signed `age_over_18 = true` item and a one-per-hour nullifier are all checked
inside the proof. The site learns only yes, and no name, birth date, document or
issuer reaches the chain.

## Roles

| Role | Recognised by | Can |
|---|---|---|
| Admin | Knowing the secret whose hash is `adminPk` (witness `adminSecret`) | Add trusted issuers, register sites |
| Holder | Anyone holding a credential signed by a trusted issuer | Prove a pass for a registered site, once per site per hour per credential |
| Merchant | Nobody on chain; reads `sessions` from the indexer | Check that its session id passed |

## Public ledger fields

| Field | Type | Written by | Why public |
|---|---|---|---|
| `adminPk` | `Bytes<32>` (sealed) | constructor | Lets anyone check admin actions without revealing the admin |
| `itemTailHash` | `Bytes<32>` (sealed) | constructor | The over-18 item template; anyone can recompute it |
| `issuers` | `MerkleTree<8, Bytes<32>>` | `addIssuer` | The trust list's root, proven against without saying which issuer |
| `issuerCount` | `Counter` | `addIssuer` | Public stat for the checker page |
| `sites` | `Map<Bytes<32>, Boolean>` | `registerSite` | Which sites may ask for a pass |
| `nullifiers` | `Set<Bytes<32>>` | `provePass` | Stops reuse of a credential on one site within one hour |
| `sessions` | `Map<Bytes<32>, Bytes<32>>` | `provePass` | The merchant polls its session id to unlock checkout |
| `passes` | `Counter` | `provePass` | Public stat for the checker page |

## Private state

`HelikiaPrivateState` in `contract/witnesses.ts`:
- Admin: `adminSecret` (32 bytes), from `.helikia/admin.json`.
- Holder: `credential` (Sig_structure bytes, ES256 signature, issuer public key,
  the 100-byte age_over_18 item), parsed from a `creds/*.json` test credential
  the holder imports. It stays in the browser or the CLI process.

## Circuits

| Circuit | Caller | Args | Effect | Asserts |
|---|---|---|---|---|
| `addIssuer` | Admin | `pk: Secp256r1Point` | Inserts `issuerLeaf(pk)` into `issuers`; `issuerCount += 1` | "Only the admin can do this" |
| `registerSite` | Admin | `siteId: Bytes<32>` | `sites[siteId] = true` | "Only the admin can do this" |
| `provePass` | Holder | `siteId`, `sessionId: Bytes<32>`, `epoch: Uint<32>` | Inserts the nullifier, `sessions[sessionId] = siteId`, `passes += 1` | "Unknown site"; "Session already used"; "Epoch has not started"; "Epoch is over"; "Bad issuer signature"; "Path is not for this issuer"; "Untrusted issuer"; "Item not signed by issuer"; "Not an over-18 item"; "Credential already used on this site this hour" |
| `adminKey` (pure) | Anyone, off chain | `sk: Bytes<32>` | `persistentHash(["helikia:admin", sk])` | None |
| `issuerLeaf` (pure) | Anyone, off chain | `pk: Secp256r1Point` | `persistentHash(["helikia:issuer", X(pk), Y(pk)])`: the trust-list leaf | None |
| `nullifierOf` (pure) | Anyone, off chain | `h`, `site: Bytes<32>`, `epoch: Uint<32>` | `persistentHash(NullifierInput{"helikia:nul", h, site, epoch})` | None |

## Witnesses

| Witness | Returns | From private state |
|---|---|---|
| `adminSecret` | `Bytes<32>` | `adminSecret` |
| `sigStructure` | `Bytes<508>` | `credential.sigStructure` |
| `issuerSig` | `Secp256r1EcdsaSignature` | `credential.signature` |
| `issuerKey` | `Secp256r1Point` | `credential.issuerPub` |
| `issuerPath` | `MerkleTreePath<8, Bytes<32>>` | Looked up in the ledger's `issuers` tree |
| `ageItem` | `Bytes<100>` | `credential.ageItem` |

## Privacy invariants

- Never on chain: the signed credential bytes (Sig_structure / MSO) → `sigStructure`
- Never on chain: the credential's hash, which would link passes → `credentialHash`
- Never on chain: the issuer's signature → `signatureR`
- Never on chain: the age_over_18 item → `ageItem`
- Never on chain: the item's random salt → `ageItemRandom`
- Never on chain: which issuer signed (its public key) → `issuerX`
- Never on chain: the issuer key's Y coordinate → `issuerY`
- Never on chain: the holder's family name item → `familyNameItem`
- Never on chain: the holder's birth date item → `birthDateItem`
- Never on chain: the admin secret → `adminSecret`

## Accepted leaks

- The site id, the session id and the hour (epoch) of each pass are public by
  design: the merchant needs them.
- The nullifier is public. It links passes by one credential only within one
  site and one hour (that is its job); across sites or hours it is unlinkable.
- Circuit names, timing and the fee-paying wallet are public, as for every
  Midnight transaction. A shop should not pay fees from a wallet tied to a person.
- The trust list's members are public through `addIssuer`'s transactions; which
  of them signed a given credential is not.

## Out of scope

- Holder binding: the MSO's device key is not checked, so a copied credential
  file works (stretch goal: a second P-256 signature over a challenge).
- Expiry in-circuit: `validUntil` is checked off chain by the wallet and CLI only.
- IACA certificate chains: the trust list holds raw Document Signer keys.
- Real issuers' mdocs: one fixed template (SIG_LEN 508, DIGEST_OFF 98).
- Admin rotation (`adminPk` is sealed).

## Test-only contracts

None.
