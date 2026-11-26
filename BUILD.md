# Helikia — Build Guide

This is the build spec for Claude Code. Read it together with `ARCHITECTURE.md` (the why) and `PROGRESS.md` (the gates and the day plan). **Where this file and `ARCHITECTURE.md` disagree, this file wins**: it was written after checking every API against the Compact compiler source (toolchain 0.36.1) and the official `midnightntwrk/midnight-examples` repo.

Every Compact type, stdlib circuit and harness pattern below was checked against those sources. The contract below has **not been compiled yet** (no compiler was available while writing this). Compiling it is gate G1, and fixing whatever the compiler reports is the first job.

---

## 0. Changes from ARCHITECTURE.md (read first)

| # | ARCHITECTURE.md said | Correct / decided | Why |
| --- | --- | --- | --- |
| 1 | `yarn env:up` | **npm**, not yarn: `npm run env:up` from the example folder | midnight-examples is an npm workspace monorepo (npm ≥ 11.10) |
| 2 | Start from midnight-examples | Start from a **copy of the whole midnight-examples repo** and add `examples/helikia` with its generator (section 2) | The generator, the in-memory simulator, the deploy scripts and the browser UI template all live there. `npx mnkit` does **not** work: the `mnkit` package on npm is an empty placeholder (0.0.1, "first release coming soon") |
| 3 | Preprod indexer is a plain URL | Preprod node and indexer are **Blockfrost** endpoints and need a **`BLOCKFROST_PROJECT_ID`** | `toolchain.json` → `networks.preprod`. Create a free Blockfrost account and a *Midnight Preprod* project on Thursday, so the key is ready before Saturday |
| 4 | Merchant learns of the pass from a `Misc` **event** | Merchant reads a **`sessions` map in public ledger state**. The event is a stretch goal | Events only appear in `experimental/` in midnight-examples, and the indexer filter value for `Misc` events is unverified. Reading ledger state is a stable, tested path (`queryContractState`) |
| 5 | `epoch` is a free argument | `epoch` is **bound to block time**: `epoch * 3600 ≤ now < (epoch+1) * 3600` | Otherwise the prover picks a new epoch every time and the nullifier limits nothing |
| 6 | Merkle leaf = `persistentHash(dsKey)` | Leaf = `persistentHash([tag, X(pk), Y(pk)])`, via the pure circuit `issuerLeaf` | Toolchain 0.36 can't `serialize` a `Secp256r1Point`. Casting the coordinates to `Bytes<32>` is supported |
| 7 | Check `age_over_18` with a slice compare plus a value byte | One check: SHA-256 of the item's last 26 bytes equals a **sealed constant set at deploy** (`itemTailHash`) | Avoids byte-indexing and hex-literal syntax we couldn't verify. The deploy argument is public and anyone can recompute it |
| 8 | `sites: Map<Bytes<32>, Uint<8>>` with min age | `sites: Map<Bytes<32>, Boolean>` | The MVP template only carries `age_over_18`. `age_over_21` is roadmap |
| 9 | Three separate frontends | **One** browser app (from the `new:ui` template) with three routes: `/wallet`, `/shop`, `/verify` | One build, one wallet connection, less to break |
| 10 | Pragma `>= 0.28.0` | `pragma language_version 0.28;` | That is what every verified example uses |

---

## 1. Environment (Thursday morning)

```bash
# Node 22+ and npm 11.10+
nvm install 22 && nvm use 22
npm install -g npm@11

# Docker Desktop (or Docker Engine) running — needed for the local network and proof server
docker --version

# Compact CLI + compiler 0.36.1 (the repo's first `npm run compile` also installs them)
curl --proto '=https' --tlsv1.2 -LsSf \
  https://github.com/midnightntwrk/compact/releases/download/compact-v0.5.3/compact-installer.sh | sh
compact update 0.36.1
compact compile --version   # must print 0.36.1
```

Windows: use WSL2 (Ubuntu). midnight-examples supports only Linux, macOS and WSL.

Accounts needed before Saturday:
- Blockfrost (Midnight Preprod project) → `BLOCKFROST_PROJECT_ID`
- Preprod faucet: https://midnight-tmnight-preprod.nethermind.dev/
- A browser wallet set to Preprod (Lace or 1AM). In Lace, set the indexer explicitly; the old default answers 410.

---

## 2. Bootstrap the repo

```bash
git clone https://github.com/midnightntwrk/midnight-examples.git helikia
cd helikia
rm -rf .git && git init && git checkout -b main
npm install
npm run new:example -- helikia --witnesses
```

This creates `examples/helikia/` with: `contract/` (`helikia.compact`, `index.ts`, `witnesses.ts`, `deploy-args.ts`), `src/` (config, providers, wallet, deployments, `test/sim.ts`), `scripts/` (deploy, wait-for-dust), `compose.yml`, `SPEC.md` and `AGENTS.md`.

Then:
- Keep `LICENSE` (Apache-2.0 — it satisfies the AKINDO gate). Add a `NOTICE` line: "Built on midnightntwrk/midnight-examples (Apache-2.0)".
- Put `ARCHITECTURE.md`, `PROGRESS.md`, `BUILD.md` and `CLAUDE.md` at the repo root. Move the original root `README.md` to `docs/midnight-examples-README.md` and write a Helikia README on Sunday.
- **Read these before writing code:** `AGENTS.md` (root), `docs/compact-gotchas.md`, `docs/patterns.md`, and `examples/voting/` (the closest example: Merkle-tree membership, nullifiers, admin secret, witnesses, sim tests).
- Push to GitHub as public repo `helikia` and add the topic `midnightntwrk`.
- Optional, Sunday only: delete other `examples/*` and `experimental/`, but only if `npm install && npm run compile -w @midnight-ntwrk/example-helikia && npm run test:sim -w @midnight-ntwrk/example-helikia` still pass afterwards. If anything breaks, restore them.

**Rules (from the repo's AGENTS.md):** never bump `@midnight-ntwrk/*`, the compiler, Node or npm pins. Never commit `.env.preprod`, `midnight-level-db/` or `.wallet-state/`. `contract/witnesses.ts` runs in the browser, so no `node:*` imports there.

Per-example loop (from `examples/helikia`):

```bash
npm run compile:fast      # no proving keys, seconds — enough for typecheck + sim tests
npm run new:example -- helikia --derive   # (from repo root) fills @generated-stub regions after first compile
npm run typecheck
npm run test:sim          # in-memory tests, no Docker
npm run compile           # full compile with proving keys (G1)
npm run validate -- --keep-net   # local network, DUST, devnet tests
```

---

## 3. Final layout

```
helikia/                         (repo root = trimmed midnight-examples)
├── ARCHITECTURE.md  PROGRESS.md  BUILD.md  CLAUDE.md  README.md  LICENSE  NOTICE
└── examples/helikia/
    ├── SPEC.md                  # fill from section 5 (repo convention, reviewed before code)
    ├── contract/
    │   ├── helikia.compact      # section 5
    │   ├── witnesses.ts         # section 6
    │   ├── deploy-args.ts       # constructor arg: itemTailHash
    │   └── index.ts             # generated wiring
    ├── issuer/
    │   ├── cbor.ts              # tiny deterministic CBOR encoder (section 4.2)
    │   ├── template.ts          # builds item, MSO, Sig_structure (section 4)
    │   ├── issue.ts             # CLI: npm run issue -- --name alice --out creds/alice.json
    │   └── layout.test.ts       # asserts every constant in section 4.4
    ├── creds/                   # test credentials (JSON) — commit 3–5 demo ones, never real data
    ├── src/
    │   ├── test/helikia.sim.test.ts    # section 7
    │   ├── test/helikia.test.ts        # devnet end-to-end
    │   └── (config.ts, providers.ts, wallet.ts, deployments.ts — generated)
    ├── scripts/ (deploy.ts, admin.ts: add-issuer / register-site, pass.ts: headless pass)
    └── ui/                      # npm run new:ui helikia — routes /wallet /shop /verify
```

Add to `examples/helikia/package.json` scripts:
`"issue": "vite-node issuer/issue.ts --"`, `"admin": "vite-node scripts/admin.ts --"`, `"pass": "vite-node scripts/pass.ts --"`.
Dependencies already present in examples: `@noble/curves` 2.4.0 and `@noble/hashes` 2.4.0 (use the same versions as `examples/voting/package.json`).

---

## 4. Test credential (issuer) — gate G2

The credential is ISO 18013-5-shaped: the same IssuerSignedItem, MSO, COSE_Sign1 and Sig_structure byte structure that a real mdoc uses. It's a **test credential** from our own issuer key, and the README must say so.

### 4.1 Keys
- Issuer (Document Signer) key: P-256 via `@noble/curves/nist.js` → `p256.utils.randomSecretKey()`. Save it in `issuer/.keys/ds.json`, gitignored, and commit only the public key in `issuer/ds.pub.json`.
- Public key: `p256.getPublicKey(sk, false)` → 65 bytes `04 || X || Y`. Store X and Y as big-endian hex.
- Device key (for later device binding): one more P-256 key per credential. Its X and Y go into the MSO.

### 4.2 Deterministic CBOR
Write a ~60-line encoder (`issuer/cbor.ts`) covering only: unsigned/negative ints, byte strings, text strings, arrays, maps (**keys in the insertion order given**), `true`, and tags. Always use the **shortest length encoding**. Don't use a library for *encoding*: we need byte-exact, predictable output. Use `cbor-x` (1.6.x) only in `layout.test.ts` to *decode* our bytes and check that they're valid CBOR.

### 4.3 Structures (exact)

**age_over_18 IssuerSignedItem** (map, 4 entries, in this order):
```
{ "digestID": 0, "random": <32 random bytes>, "elementIdentifier": "age_over_18", "elementValue": true }
```
Encodes to exactly **96 bytes**:
```
a4 | 68 "digestID" | 00 | 66 "random" | 58 20 <32 bytes> | 71 "elementIdentifier" | 6b "age_over_18" | 6c "elementValue" | f5
```
**IssuerSignedItemBytes** = tag 24 over a byte string of those 96 bytes = `d8 18 58 60 || item96` → **ITEM_LEN = 100**.
Its digest (what goes in the MSO) = `SHA-256(IssuerSignedItemBytes)`.

Other items (family_name, birth_date, age_over_21, …): digestIDs 1..4, same shape and any values. Their lengths don't matter, because only their digests enter the MSO, and those are always 32 bytes.

**MSO** (map, in this order):
```
{
  "version": "1.0",
  "digestAlgorithm": "SHA-256",
  "valueDigests": { "org.iso.18013.5.1": { 0: bstr32, 1: bstr32, 2: bstr32, 3: bstr32, 4: bstr32 } },
  "deviceKeyInfo": { "deviceKey": { 1: 2, -1: 1, -2: bstr32 X, -3: bstr32 Y } },
  "docType": "org.iso.18013.5.1.mDL",
  "validityInfo": { "signed": tag0 "YYYY-MM-DDTHH:MM:SSZ", "validFrom": tag0 <same format>, "validUntil": tag0 <same format> }
}
```
Dates are always 20 characters (`2026-11-26T00:00:00Z`), so the length is fixed.
**MobileSecurityObjectBytes** = `tag 24 (bstr .cbor MSO)`.

**COSE_Sign1** = `[ protected, unprotected, payload, signature ]`
- protected = bstr of `{1: -7}` → bytes `a1 01 26` (ES256)
- unprotected = `{}` (production would carry `33: x5chain`; we trust raw DS keys instead, see section 10)
- payload = MobileSecurityObjectBytes
- signature = 64 bytes `r || s`

**Sig_structure** (this is what gets signed, and what the circuit hashes):
```
[ "Signature1", h'a10126', h'', MobileSecurityObjectBytes ]
```
→ `84 6a "Signature1" 43 a1 01 26 40 59 <len16> <MobileSecurityObjectBytes>`

### 4.4 Signing and layout constants
```ts
const msg = encodeSigStructure(msoBytes);           // Uint8Array, length SIG_LEN
const h = sha256(msg);                               // @noble/hashes/sha2.js
const sig = p256.sign(h, dsSk, { prehash: false });  // 64-byte compact r||s, low-s
if (!p256.verify(sig, h, dsPub, { prehash: false })) throw new Error('self-check failed');
const r = bytesToNumberBE(sig.slice(0, 32)), s = bytesToNumberBE(sig.slice(32));
```
(Check the `sign`/`verify` option names against the installed `@noble/curves` 2.4.0 typings. Passing the digest with `prehash: false` makes the hashing explicit.)

`issue.ts` must compute and print these, and `layout.test.ts` must assert them for 20 random credentials:

| Constant | Value | How |
| --- | --- | --- |
| `ITEM_LEN` | **100** | fixed by 4.3 |
| `TAIL_OFF` | **74** | offset of `6b` in IssuerSignedItemBytes |
| `TAIL_LEN` | **26** | `6b "age_over_18" 6c "elementValue" f5` |
| `itemTailHash` | `SHA-256(6b 'age_over_18' 6c 'elementValue' f5)` | constructor argument at deploy |
| `SIG_LEN` | computed (expect ~330–420) | `msg.length`. Must be identical for every credential |
| `DIGEST_OFF` | computed | index of the age_over_18 digest inside `msg`. Assert it **occurs exactly once** and is the same for every credential |

Put `SIG_LEN` and `DIGEST_OFF` as **literals** in `helikia.compact` (Compact needs compile-time sizes and constant slice offsets). The test fails if the issuer and the contract ever disagree.

### 4.5 Credential file (`creds/<name>.json`) — what the holder imports
```json
{
  "format": "helikia-test-mdoc-v1",
  "docType": "org.iso.18013.5.1.mDL",
  "displayName": "Alice (test)",
  "issuerPub": { "x": "<hex BE>", "y": "<hex BE>" },
  "sigStructure": "<hex, SIG_LEN bytes>",
  "signature": { "r": "<hex BE>", "s": "<hex BE>" },
  "ageItem": "<hex, 100 bytes>",
  "otherItems": { "family_name": "<hex>", "birth_date": "<hex>" },
  "validUntil": "2027-11-26T00:00:00Z"
}
```
Also write a `"cose"` hex field holding the full COSE_Sign1 for anyone who wants to check it with another mdoc tool. Stretch: verify one credential with `@m-doc/core` 1.1.0 in a test. That would likely need an X.509 `x5chain`, so skip it if it costs more than an hour.

**G2 passes when:** `npm run issue` writes 3 credentials, `layout.test.ts` is green, and an off-chain verifier (`issuer/verify.ts`: recompute `h`, `p256.verify`, `sha256(ageItem) == msg[DIGEST_OFF..+32]`, tail hash) accepts all three and rejects a tampered copy.

---

## 5. Contract — `contract/helikia.compact` (gate G1)

Replace `412` and `177` with the `SIG_LEN` and `DIGEST_OFF` that `issue.ts` prints.

```compact
pragma language_version 0.28;
import CompactStandardLibrary;

// ---- Public state ----
export sealed ledger adminPk: Bytes<32>;        // hash of the admin secret
export sealed ledger itemTailHash: Bytes<32>;   // SHA-256 of 6b"age_over_18"6c"elementValue"f5
export ledger issuers: MerkleTree<8, Bytes<32>>; // trusted Document Signer keys (as leaves)
export ledger issuerCount: Counter;
export ledger sites: Map<Bytes<32>, Boolean>;
export ledger nullifiers: Set<Bytes<32>>;       // one per credential, per site, per hour
export ledger sessions: Map<Bytes<32>, Bytes<32>>; // merchant session id -> site id
export ledger passes: Counter;

// ---- Private inputs (never leave the holder's machine) ----
witness adminSecret(): Bytes<32>;
witness sigStructure(): Bytes<412>;               // SIG_LEN
witness issuerSig(): Secp256r1EcdsaSignature;
witness issuerKey(): Secp256r1Point;
witness issuerPath(leaf: Bytes<32>): MerkleTreePath<8, Bytes<32>>;
witness ageItem(): Bytes<100>;                    // ITEM_LEN

struct NullifierInput {
  tag: Bytes<32>,
  credential: Bytes<32>,
  site: Bytes<32>,
  epoch: Uint<32>,
}

constructor(tailHash: Bytes<32>) {
  adminPk = disclose(adminKey(adminSecret()));
  itemTailHash = disclose(tailHash);
}

export pure circuit adminKey(sk: Bytes<32>): Bytes<32> {
  return persistentHash<Vector<2, Bytes<32>>>([pad(32, "helikia:admin"), sk]);
}

export pure circuit issuerLeaf(pk: Secp256r1Point): Bytes<32> {
  return persistentHash<Vector<3, Bytes<32>>>([
    pad(32, "helikia:issuer"),
    secp256r1PointX(pk) as Bytes<32>,
    secp256r1PointY(pk) as Bytes<32>
  ]);
}

export pure circuit nullifierOf(h: Bytes<32>, site: Bytes<32>, epoch: Uint<32>): Bytes<32> {
  return persistentHash<NullifierInput>(
    NullifierInput { tag: pad(32, "helikia:nul"), credential: h, site: site, epoch: epoch });
}

circuit requireAdmin(): [] {
  assert(disclose(adminKey(adminSecret())) == adminPk, "Only the admin can do this");
}

export circuit addIssuer(pk: Secp256r1Point): [] {
  requireAdmin();
  const leaf = disclose(issuerLeaf(pk));
  issuers.insert(leaf);
  issuerCount.increment(1);
}

export circuit registerSite(siteId: Bytes<32>): [] {
  requireAdmin();
  sites.insert(disclose(siteId), true);
}

export circuit provePass(siteId: Bytes<32>, sessionId: Bytes<32>, epoch: Uint<32>): [] {
  const site = disclose(siteId);
  const session = disclose(sessionId);
  const e = disclose(epoch);
  assert(sites.member(site), "Unknown site");
  assert(!sessions.member(session), "Session already used");

  // epoch = current hour
  const start = (e * 3600) as Uint<64>;
  assert(blockTimeGte(start), "Epoch has not started");
  assert(blockTimeLt((start + 3600) as Uint<64>), "Epoch is over");

  // 1. issuer signature over the exact Sig_structure bytes (SHA-256 in-circuit)
  const msg = sigStructure();
  const h = persistentHash<Bytes<412>>(msg);
  const pk = issuerKey();
  assert(disclose(secp256r1EcdsaVerify(h, issuerSig(), pk)), "Bad issuer signature");

  // 2. issuer is on the trust list (without revealing which one)
  const leaf = issuerLeaf(pk);
  const path = issuerPath(leaf);
  assert(disclose(path.leaf == leaf), "Path is not for this issuer");
  assert(issuers.checkRoot(disclose(merkleTreePathRoot<8, Bytes<32>>(path))), "Untrusted issuer");

  // 3. the issuer signed this exact age_over_18 item
  const item = ageItem();
  assert(disclose(slice<32>(msg, 177) == persistentHash<Bytes<100>>(item)), "Item not signed by issuer");

  // 4. and it says age_over_18 = true
  assert(disclose(persistentHash<Bytes<26>>(slice<26>(item, 74)) == itemTailHash), "Not an over-18 item");

  // 5. one pass per credential, per site, per hour
  const nul = disclose(nullifierOf(h, site, e));
  assert(!nullifiers.member(nul), "Credential already used on this site this hour");
  nullifiers.insert(nul);
  sessions.insert(session, site);
  passes.increment(1);
}

export circuit rotateAdmin(newAdminPk: Bytes<32>): [] {
  requireAdmin();
  // adminPk is sealed; if Compact rejects writing it here, drop `sealed` on adminPk
  // (keep it on itemTailHash) — note the decision in PROGRESS.md.
}
```

Notes for whoever compiles this:
- **`rotateAdmin` is a placeholder.** A `sealed` field can't be written after the constructor. Either remove `sealed` from `adminPk` and write `adminPk = disclose(newAdminPk);`, or delete the circuit. Removing it from the MVP is fine.
- Facts checked against stdlib 0.36.1: `secp256r1EcdsaVerify(msgHash: Bytes<32>, sig: Secp256r1EcdsaSignature{r,s: Secp256r1Scalar}, pk: Secp256r1Point): Boolean`, with the digest passed big-endian (the library flips it). `secp256r1PointX/Y(pt): Secp256r1Base`, castable to `Bytes<32>` (little-endian). `persistentHash<Bytes<N>>` is plain SHA-256 (the compiler's own KAT test). `MerkleTreePath<#n,T> { leaf, path }` and `merkleTreePathRoot<#n,T>`. `blockTimeLt/Gte(Uint<64>)` take seconds.
- The pattern `assert(disclose(...))` on witness-derived booleans is copied from `examples/voting` (`cast`).
- If the compiler rejects something, fix it the way the nearest example does it. Don't invent syntax. The Midnight Expert plugin and `docs/compact-gotchas.md` are the references.
- **Too big or too slow?** Run `npm run compile` and note the circuit size it prints for `provePass`. If keygen fails or the first local proof takes more than 3 minutes, take the fallback in PROGRESS.md G1 (shorter signed record → smaller `SIG_LEN`), or split `provePass` into two transactions as a last resort.

**G1 passes when:** `npm run compile` (with keys) succeeds, `npm run test:sim` happy path passes, and the first local `provePass` in G3 proves in under 3 minutes. Record the time in PROGRESS.md.

---

## 6. Witnesses — `contract/witnesses.ts`

Browser-safe (no `node:*`). Shape copied from `examples/voting/contract/witnesses.ts`.

```ts
import { type Ledger, type Witnesses } from './managed/helikia/contract/index.js';
import { type WitnessContext } from '@midnight-ntwrk/midnight-js-protocol/v9/compact-runtime';

export type HelikiaCredential = {
  readonly sigStructure: Uint8Array;            // SIG_LEN bytes
  readonly signature: { r: bigint; s: bigint };
  readonly issuerPub: { x: bigint; y: bigint };
  readonly ageItem: Uint8Array;                  // 100 bytes
};

export type HelikiaPrivateState = {
  readonly adminSecret?: Uint8Array;             // admin only
  readonly credential?: HelikiaCredential;       // holder only
};

const need = <T>(v: T | undefined, what: string): T => {
  if (v === undefined) throw new Error(`No ${what} in private state`);
  return v;
};

export const witnesses: Witnesses<HelikiaPrivateState> = {
  adminSecret: ({ privateState }) => [privateState, need(privateState.adminSecret, 'admin secret')],
  sigStructure: ({ privateState }) => [privateState, need(privateState.credential, 'credential').sigStructure],
  issuerSig: ({ privateState }) => [privateState, need(privateState.credential, 'credential').signature],
  issuerKey: ({ privateState }) => {
    const { x, y } = need(privateState.credential, 'credential').issuerPub;
    return [privateState, { x, y, identity: false }];   // runtime Secp256r1Point = { x, y, identity }
  },
  issuerPath: ({ privateState, ledger }, leaf) => {
    const path = ledger.issuers.findPathForLeaf(leaf);
    if (path === undefined) throw new Error('Issuer is not on the trust list');
    return [privateState, path];
  },
  ageItem: ({ privateState }) => [privateState, need(privateState.credential, 'credential').ageItem],
};

export type { Ledger, Witnesses, WitnessContext };
```

- `Secp256r1EcdsaSignature` in TypeScript is `{ r: bigint, s: bigint }` and `Secp256r1Point` is `{ x: bigint, y: bigint, identity: boolean }` (checked in `compact/runtime/src/compact-types.ts` and the compiler's Wycheproof test harness).
- `addIssuer` takes the point as a circuit argument: `{ x, y, identity: false }`.
- Converting a credential file: `BigInt('0x' + hex)` for r, s, x and y; `fromHex` for the byte strings.

---

## 7. Tests — `src/test/helikia.sim.test.ts` (gate G3, first half)

Use the generated `src/test/sim.ts` (`Sim.deploy`, `sim.call`, `sim.as`, `expectRejects`, `assertNotInPublicState`). `examples/voting/src/test/voting.sim.test.ts` is the model. Failing asserts are rejected locally before proving, so negative tests are cheap: **one per guard**.

| # | Test | Expect |
| --- | --- | --- |
| 1 | deploy; admin `addIssuer(dsPub)`; `registerSite(shop)`; holder `provePass(shop, s1, nowEpoch)` | passes = 1, `sessions[s1] == shop`, nullifier present |
| 2 | credential signed by a key **not** added | rejects `Untrusted issuer` |
| 3 | tamper 1 byte of `ageItem` (inside `random`) | rejects `Item not signed by issuer` |
| 4 | credential issued with `age_over_18: false` (`f4`) | rejects `Not an over-18 item` |
| 5 | flip 1 byte of `sigStructure` outside the digest | rejects `Bad issuer signature` |
| 6 | swap in another credential's `signature` | rejects `Bad issuer signature` |
| 7 | same credential, same site, same epoch, new session | rejects `Credential already used on this site this hour` |
| 8 | same credential, **different** site | passes (different nullifier) |
| 9 | reuse session id | rejects `Session already used` |
| 10 | unregistered site | rejects `Unknown site` |
| 11 | `addIssuer` / `registerSite` from a non-admin secret | rejects `Only the admin can do this` |
| 12 | epoch in the future / past | rejects `Epoch has not started` / `Epoch is over` (if the simulator lets you set block time; otherwise test this on devnet) |
| 13 | **privacy**: after test 1, `assertNotInPublicState` for `sigStructure`, `ageItem`, the 32-byte `random`, the issuer X coordinate, and the family_name bytes | none found |

Devnet suite (`src/test/helikia.test.ts`): deploy → addIssuer → registerSite → provePass → read `sessions` back from the indexer → the same pass again is refused. Log the proving time.

Add a CI workflow (copy the repo's existing one, limited to `examples/helikia`) running `compile:fast`, `typecheck` and `test:sim` on push. Print the pass/fail counts in the README.

---

## 8. Scripts

- `scripts/deploy.ts` (generated) + `deploy-args.ts`: the constructor argument is `itemTailHash = sha256(hex"6b" + "age_over_18" + hex"6c" + "elementValue" + hex"f5")`. The admin secret comes from `src/keys.ts`, the way voting does it. Deployments are recorded in `deployments/<network>.json`, so commit the preprod one.
- `scripts/admin.ts`: `add-issuer --pub issuer/ds.pub.json` and `register-site --name helikia-demo-wine-shop` (siteId = `sha256("helikia:site:" + name)`).
- `scripts/pass.ts`: headless holder for testing and for a backup demo: `--cred creds/alice.json --site <name> --session <hex>`. It computes `epoch = floor(nowSeconds / 3600)`. If the error is `Epoch is over`, retry once with the new epoch.

Remote networks (from the repo README): `npm run wallets:new`, fund from the faucet, put `MIDNIGHT_PREPROD_SEED=<hex>` and `BLOCKFROST_PROJECT_ID=<id>` in `.env.preprod` (gitignored), `npm run proof:up` (local proof server), `npm run wait:dust`, then `npm run deploy:preprod`.

---

## 9. Browser app (Saturday) — `npm run new:ui helikia`

Run `npm run compile` (full keys) first; the UI template refuses without them. The template gives you wallet connect (Lace/1AM through the DApp connector), deploy/join, a ledger view and a form per circuit. Read `ui/AGENTS.md` and keep the template-owned files untouched. Build three routes on top:

**`/shop` — "Vinoteca (demo)"** (the merchant)
- On load: `siteId = sha256("helikia:site:helikia-demo-wine-shop")`, `sessionId = 32 random bytes` (`crypto.getRandomValues`).
- Products are visible, checkout is locked. A "Verify age with Helikia" button opens `/wallet?site=<hex>&session=<hex>`.
- Poll contract state every 4 s (`publicDataProvider.queryContractState(address)` → `ledger(state.data).sessions.member(sessionId)`). When the session appears, unlock checkout and show "Age verified — we learned nothing else".

**`/wallet` — holder**
- "Import credential" (file picker for `creds/*.json`). Stored in the private-state provider, never sent anywhere.
- A card showing the credential name and "issued by: test issuer". When `site` and `session` are in the URL: "Vinoteca asks: are you over 18? It will learn only yes/no." Button → `provePass(site, session, currentEpoch)`.
- Progress states: building proof → submitting → done. Proving takes a while, so show elapsed seconds.

**`/verify` — public checker** (no wallet)
- Inputs: contract address (prefilled) and session id. It shows `sessions[session] → site`, the total `passes`, and the number of trusted issuers. It reads straight from the indexer.

Style: light theme, plain and clean. Include a footer "What the shop saw / what stayed on your device" that mirrors the public/private table.

Local-network browser wallet funding: `npm run fund:wallet <mn_dust_…> [mn_addr_…]`. The UI prints the command for you.

---

## 10. Honest limits (copy into README)

Same as ARCHITECTURE.md "Threat model", plus:
- Trust is in **raw Document Signer keys** on the admin's list, not an IACA certificate chain (`x5chain` is not carried or checked).
- The circuit fixes **one credential template** (fixed lengths and offsets). Real issuers' mdocs differ in length, so supporting them means one circuit per template.
- One pass per credential, per site, per hour. A second purchase within the hour needs another credential (demo: issue several).
- Session ids are bearer values: whoever proves first for a session claims it. That's fine because the shop only hands the session id to its own customer's browser.

---

## 11. Deck and video (Sunday/Monday)

Deck (8 slides): (1) Helikia: prove you're 18+ without showing your ID · (2) the problem: ID uploads leak (Discord, 70k IDs) and the laws are arriving (EU age-verification app) · (3) the insight: the phone already holds an issuer-signed credential, and Ledger 9 can verify P-256 in-circuit · (4) demo screenshots · (5) how it works (the flow diagram) · (6) public vs private table · (7) who pays: age-gated merchants per verification, and the roadmap (real wallet templates, device binding, IACA trust lists) · (8) team and ask.

Video (≤ 3 min, narrated): 0:00 problem (15 s) → 0:15 shop locked → holder imports credential → proves → shop unlocks (60 s) → 1:15 `/verify` shows the pass with no wallet; explorer link (20 s) → 1:35 contract walk-through: the five checks (40 s) → 2:15 trap tests run green (15 s) → 2:30 limits and roadmap (20 s).
