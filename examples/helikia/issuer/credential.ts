// Issuing and parsing Helikia test credentials (BUILD.md 4.4-4.5).
// Browser-safe: no node:* imports, so the wallet UI can reuse parseCredential.
import { p256 } from '@noble/curves/nist.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, concatBytes, hexToBytes, randomBytes } from '@noble/hashes/utils.js';
import {
  DOC_TYPE,
  ITEM_LEN,
  ITEM_TAIL_HASH,
  LAYOUT,
  TAIL_LEN,
  TAIL_OFF,
  type Person,
  ageAt,
  buildMdoc,
  encodeCoseSign1,
  findAll,
} from './template.js';

export const CREDENTIAL_FORMAT = 'helikia-test-mdoc-v1';

/** What the holder imports (`creds/<name>.json`). Test data only — never real personal data. */
export type CredentialFile = {
  readonly format: typeof CREDENTIAL_FORMAT;
  readonly docType: string;
  readonly displayName: string;
  readonly issuerPub: { readonly x: string; readonly y: string };
  readonly sigStructure: string;
  readonly signature: { readonly r: string; readonly s: string };
  readonly ageItem: string;
  readonly otherItems: { readonly [identifier: string]: string };
  readonly validFrom: string;
  readonly validUntil: string;
  /** Full COSE_Sign1 (hex), for checking with other mdoc tools. */
  readonly cose: string;
  /** Device key for later device binding. TEST credential, so the secret is included. */
  readonly deviceKey: { readonly x: string; readonly y: string; readonly d: string };
};

/** The parsed form the witnesses need (matches contract/witnesses.ts HelikiaCredential). */
export type ParsedCredential = {
  readonly displayName: string;
  readonly sigStructure: Uint8Array;
  readonly signature: { readonly r: bigint; readonly s: bigint };
  readonly issuerPub: { readonly x: bigint; readonly y: bigint };
  readonly ageItem: Uint8Array;
  readonly validUntil: string;
};

export type IssuerKey = { readonly secret: Uint8Array; readonly x: Uint8Array; readonly y: Uint8Array };

export const hex32 = (n: bigint): string => n.toString(16).padStart(64, '0');

export function issuerKeyFromSecret(secret: Uint8Array): IssuerKey {
  const pub = p256.getPublicKey(secret, false); // 04 || X || Y
  return { secret, x: pub.slice(1, 33), y: pub.slice(33, 65) };
}

export const newIssuerKey = (): IssuerKey => issuerKeyFromSecret(p256.utils.randomSecretKey());

const day = (d: Date): string => `${d.toISOString().slice(0, 10)}T00:00:00Z`;

export function issueCredential(args: {
  issuer: IssuerKey;
  person: Person;
  displayName: string;
  /** Override the truthful value (tests issue a deliberately false item). */
  ageOver18?: boolean;
  now?: Date;
}): CredentialFile {
  const now = args.now ?? new Date();
  const until = new Date(now);
  until.setUTCFullYear(until.getUTCFullYear() + 1);
  const age = ageAt(args.person.birthDate, now);
  const device = newIssuerKey();
  const parts = buildMdoc({
    person: args.person,
    randoms: [randomBytes(32), randomBytes(32), randomBytes(32), randomBytes(32), randomBytes(32)],
    deviceKey: { x: device.x, y: device.y },
    signed: day(now),
    validFrom: day(now),
    validUntil: day(until),
    ageOver18: args.ageOver18 ?? age >= 18,
    ageOver21: age >= 21,
  });

  const h = sha256(parts.sigStructure);
  const sig = p256.sign(h, args.issuer.secret, { prehash: false }); // compact r||s, low-S
  const pub = concat04(args.issuer.x, args.issuer.y);
  if (!p256.verify(sig, h, pub, { prehash: false })) throw new Error('self-check failed');

  const others: { [k: string]: string } = {};
  for (const [k, v] of Object.entries(parts.items)) if (k !== 'age_over_18') others[k] = bytesToHex(v);

  return {
    format: CREDENTIAL_FORMAT,
    docType: DOC_TYPE,
    displayName: args.displayName,
    issuerPub: { x: bytesToHex(args.issuer.x), y: bytesToHex(args.issuer.y) },
    sigStructure: bytesToHex(parts.sigStructure),
    signature: { r: bytesToHex(sig.slice(0, 32)), s: bytesToHex(sig.slice(32, 64)) },
    ageItem: bytesToHex(parts.ageItem),
    otherItems: others,
    validFrom: day(now),
    validUntil: day(until),
    cose: bytesToHex(encodeCoseSign1(parts.msoBytes, sig)),
    deviceKey: { x: bytesToHex(device.x), y: bytesToHex(device.y), d: bytesToHex(device.secret) },
  };
}

const concat04 = (x: Uint8Array, y: Uint8Array): Uint8Array => {
  const out = new Uint8Array(65);
  out[0] = 4;
  out.set(x, 1);
  out.set(y, 33);
  return out;
};

const big = (h: string): bigint => BigInt(`0x${h}`);

export function parseCredential(json: unknown): ParsedCredential {
  const c = json as CredentialFile;
  if (c?.format !== CREDENTIAL_FORMAT) throw new Error(`Not a ${CREDENTIAL_FORMAT} credential`);
  const sigStructure = hexToBytes(c.sigStructure);
  const ageItem = hexToBytes(c.ageItem);
  if (sigStructure.length !== LAYOUT.SIG_LEN)
    throw new Error(`sigStructure is ${sigStructure.length} bytes, template needs ${LAYOUT.SIG_LEN}`);
  if (ageItem.length !== ITEM_LEN) throw new Error(`ageItem is ${ageItem.length} bytes, template needs ${ITEM_LEN}`);
  return {
    displayName: c.displayName,
    sigStructure,
    ageItem,
    signature: { r: big(c.signature.r), s: big(c.signature.s) },
    issuerPub: { x: big(c.issuerPub.x), y: big(c.issuerPub.y) },
    validUntil: c.validUntil,
  };
}

export type VerifyResult = { ok: true } | { ok: false; reason: string };

/**
 * Off-chain mirror of the circuit's checks 1, 3 and 4 (signature, item digest
 * at DIGEST_OFF, over-18 tail hash), plus optional trust-list and expiry checks.
 * Byte-for-byte the same inputs `provePass` gets as witnesses.
 */
export function verifyCredential(
  json: unknown,
  opts: { trusted?: readonly { x: string; y: string }[]; now?: Date; itemTailHash?: Uint8Array } = {},
): VerifyResult {
  let p: ParsedCredential;
  try {
    p = parseCredential(json);
  } catch (e) {
    return { ok: false, reason: (e as Error).message };
  }
  const h = sha256(p.sigStructure);
  const pub = concat04(hexToBytes(hex32(p.issuerPub.x)), hexToBytes(hex32(p.issuerPub.y)));
  const sig = concatBytes(hexToBytes(hex32(p.signature.r)), hexToBytes(hex32(p.signature.s)));
  let sigOk = false;
  try {
    sigOk = p256.verify(sig, h, pub, { prehash: false });
  } catch {
    sigOk = false;
  }
  if (!sigOk) return { ok: false, reason: 'Bad issuer signature' };

  if (opts.trusted) {
    const x = hex32(p.issuerPub.x);
    const y = hex32(p.issuerPub.y);
    if (!opts.trusted.some((t) => t.x.toLowerCase() === x && t.y.toLowerCase() === y))
      return { ok: false, reason: 'Untrusted issuer' };
  }

  const signedDigest = p.sigStructure.slice(LAYOUT.DIGEST_OFF, LAYOUT.DIGEST_OFF + 32);
  if (!eq(signedDigest, sha256(p.ageItem))) return { ok: false, reason: 'Item not signed by issuer' };

  const tail = p.ageItem.slice(TAIL_OFF, TAIL_OFF + TAIL_LEN);
  const want = opts.itemTailHash ?? ITEM_TAIL_HASH;
  if (!eq(sha256(tail), want)) return { ok: false, reason: 'Not an over-18 item' };

  if (opts.now && opts.now.toISOString() >= p.validUntil.replace('Z', '.000Z'))
    return { ok: false, reason: 'Credential expired' };
  return { ok: true };
}

const eq = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

/** Number of times the age digest appears in the Sig_structure (must be exactly 1). */
export const ageDigestHits = (sigStructure: Uint8Array, ageItem: Uint8Array): number[] =>
  findAll(sigStructure, sha256(ageItem));
