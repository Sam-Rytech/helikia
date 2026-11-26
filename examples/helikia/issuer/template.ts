// The fixed Helikia test-mdoc template (BUILD.md section 4). Builds the
// IssuerSignedItems, the Mobile Security Object, the COSE Sig_structure and
// COSE_Sign1 with byte-exact, fixed-length output, so the circuit can hash a
// constant number of bytes and slice at constant offsets.
// Browser-safe: no node:* imports.
import { sha256 } from '@noble/hashes/sha2.js';
import { concatBytes } from '@noble/hashes/utils.js';
import { type CborValue, Tagged, cmap, embedded, encode } from './cbor.js';

export const NAMESPACE = 'org.iso.18013.5.1';
export const DOC_TYPE = 'org.iso.18013.5.1.mDL';

/** IssuerSignedItemBytes of the age_over_18 item: `d8 18 58 60 || item96`. */
export const ITEM_LEN = 100;
/** Offset of `6b "age_over_18"` inside IssuerSignedItemBytes. */
export const TAIL_OFF = 74;
/** `6b "age_over_18" 6c "elementValue" f5`. */
export const TAIL_LEN = 26;

/** The exact tail bytes of an age_over_18 = true item. */
export const AGE_OVER_18_TRUE_TAIL: Uint8Array = concatBytes(
  encode('age_over_18'),
  encode('elementValue'),
  encode(true),
);
/** Constructor argument `itemTailHash` = SHA-256 of the tail. Public; anyone can recompute it. */
export const ITEM_TAIL_HASH: Uint8Array = sha256(AGE_OVER_18_TRUE_TAIL);

export const AGE_DIGEST_ID = 0;

export type ElementValue = string | boolean | Tagged;

export type ItemSpec = {
  readonly digestID: number;
  readonly elementIdentifier: string;
  readonly elementValue: ElementValue;
};

/** IssuerSignedItemBytes = #6.24(bstr .cbor IssuerSignedItem). */
export function encodeItem(spec: ItemSpec, random: Uint8Array): Uint8Array {
  if (random.length !== 32) throw new Error('random must be 32 bytes');
  if (spec.digestID < 0 || spec.digestID > 23) throw new Error('digestID must be 0..23 (one CBOR byte)');
  const item = cmap(
    ['digestID', spec.digestID],
    ['random', random],
    ['elementIdentifier', spec.elementIdentifier],
    ['elementValue', spec.elementValue],
  );
  return encode(embedded(encode(item)));
}

export type MsoInput = {
  /** SHA-256 of each IssuerSignedItemBytes, indexed by digestID (0..4). */
  readonly digests: readonly Uint8Array[];
  readonly deviceKey: { readonly x: Uint8Array; readonly y: Uint8Array };
  readonly signed: string;
  readonly validFrom: string;
  readonly validUntil: string;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const tdate = (s: string): Tagged => {
  if (!DATE_RE.test(s)) throw new Error(`Date must be YYYY-MM-DDTHH:MM:SSZ (20 chars): ${s}`);
  return new Tagged(0, s);
};

/** MobileSecurityObjectBytes = #6.24(bstr .cbor MSO). */
export function encodeMso(m: MsoInput): Uint8Array {
  if (m.digests.length !== 5) throw new Error('template has exactly 5 digests');
  for (const d of m.digests) if (d.length !== 32) throw new Error('digest must be 32 bytes');
  if (m.deviceKey.x.length !== 32 || m.deviceKey.y.length !== 32) throw new Error('device key coords must be 32 bytes');
  const digestMap = cmap(...m.digests.map((d, i): [CborValue, CborValue] => [i, d]));
  const mso = cmap(
    ['version', '1.0'],
    ['digestAlgorithm', 'SHA-256'],
    ['valueDigests', cmap([NAMESPACE, digestMap])],
    ['deviceKeyInfo', cmap(['deviceKey', cmap([1, 2], [-1, 1], [-2, m.deviceKey.x], [-3, m.deviceKey.y])])],
    ['docType', DOC_TYPE],
    [
      'validityInfo',
      cmap(['signed', tdate(m.signed)], ['validFrom', tdate(m.validFrom)], ['validUntil', tdate(m.validUntil)]),
    ],
  );
  return encode(embedded(encode(mso)));
}

/** Protected header `{1: -7}` (alg ES256). */
export const PROTECTED_HEADER: Uint8Array = encode(cmap([1, -7]));

/** Sig_structure = ["Signature1", protected, external_aad = h'', payload]. This is what gets signed. */
export function encodeSigStructure(msoBytes: Uint8Array): Uint8Array {
  return encode(['Signature1', PROTECTED_HEADER, new Uint8Array(0), msoBytes]);
}

/** COSE_Sign1 = [protected, unprotected = {}, payload, signature (r||s, 64 bytes)]. */
export function encodeCoseSign1(msoBytes: Uint8Array, signature: Uint8Array): Uint8Array {
  if (signature.length !== 64) throw new Error('signature must be 64 bytes r||s');
  return encode([PROTECTED_HEADER, cmap(), msoBytes, signature]);
}

/** All indices where `needle` occurs in `hay`. */
export function findAll(hay: Uint8Array, needle: Uint8Array): number[] {
  const hits: number[] = [];
  outer: for (let i = 0; i + needle.length <= hay.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    hits.push(i);
  }
  return hits;
}

export type Person = {
  readonly familyName: string;
  readonly givenName: string;
  /** YYYY-MM-DD */
  readonly birthDate: string;
};

export type MdocParts = {
  readonly items: { readonly [identifier: string]: Uint8Array };
  readonly ageItem: Uint8Array;
  readonly msoBytes: Uint8Array;
  /** Sig_structure bytes: what the issuer signs and the circuit hashes. */
  readonly sigStructure: Uint8Array;
};

/**
 * Build the unsigned mdoc for one person. `ageOver18` defaults to the truth
 * from the birth date at `asOf`; passing it explicitly lets tests issue a
 * deliberately false/true item.
 */
export function buildMdoc(args: {
  person: Person;
  randoms: readonly Uint8Array[]; // 5 x 32 bytes, one per item
  deviceKey: { x: Uint8Array; y: Uint8Array };
  signed: string;
  validFrom: string;
  validUntil: string;
  ageOver18: boolean;
  ageOver21: boolean;
}): MdocParts {
  if (args.randoms.length !== 5) throw new Error('need 5 randoms');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(args.person.birthDate)) throw new Error('birthDate must be YYYY-MM-DD');
  const specs: ItemSpec[] = [
    { digestID: AGE_DIGEST_ID, elementIdentifier: 'age_over_18', elementValue: args.ageOver18 },
    { digestID: 1, elementIdentifier: 'family_name', elementValue: args.person.familyName },
    { digestID: 2, elementIdentifier: 'given_name', elementValue: args.person.givenName },
    // full-date: #6.1004("YYYY-MM-DD") per ISO 18013-5
    { digestID: 3, elementIdentifier: 'birth_date', elementValue: new Tagged(1004, args.person.birthDate) },
    { digestID: 4, elementIdentifier: 'age_over_21', elementValue: args.ageOver21 },
  ];
  const items: { [k: string]: Uint8Array } = {};
  const digests = specs.map((s, i) => {
    const b = encodeItem(s, args.randoms[i]!);
    items[s.elementIdentifier] = b;
    return sha256(b);
  });
  const ageItem = items['age_over_18']!;
  if (ageItem.length !== ITEM_LEN) throw new Error(`age item is ${ageItem.length} bytes, expected ${ITEM_LEN}`);
  const msoBytes = encodeMso({
    digests,
    deviceKey: args.deviceKey,
    signed: args.signed,
    validFrom: args.validFrom,
    validUntil: args.validUntil,
  });
  return { items, ageItem, msoBytes, sigStructure: encodeSigStructure(msoBytes) };
}

/** Whole years between `birthDate` (YYYY-MM-DD) and `asOf`. */
export function ageAt(birthDate: string, asOf: Date): number {
  const [y, m, d] = birthDate.split('-').map(Number) as [number, number, number];
  let age = asOf.getUTCFullYear() - y;
  const mm = asOf.getUTCMonth() + 1;
  if (mm < m || (mm === m && asOf.getUTCDate() < d)) age--;
  return age;
}

/**
 * The template's layout constants, derived from a sample mdoc with distinct
 * dummy digests. Every real credential must match these exactly
 * (issuer/layout.test.ts checks 20 random ones and the literals in helikia.compact).
 */
export function computeLayout(): { SIG_LEN: number; DIGEST_OFF: number } {
  const fill = (b: number) => new Uint8Array(32).fill(b);
  const parts = buildMdoc({
    person: { familyName: 'Sample', givenName: 'Layout', birthDate: '2000-01-01' },
    randoms: [fill(1), fill(2), fill(3), fill(4), fill(5)],
    deviceKey: { x: fill(6), y: fill(7) },
    signed: '2026-01-01T00:00:00Z',
    validFrom: '2026-01-01T00:00:00Z',
    validUntil: '2027-01-01T00:00:00Z',
    ageOver18: true,
    ageOver21: true,
  });
  const hits = findAll(parts.sigStructure, sha256(parts.ageItem));
  if (hits.length !== 1) throw new Error(`age digest found ${hits.length} times in Sig_structure`);
  return { SIG_LEN: parts.sigStructure.length, DIGEST_OFF: hits[0]! };
}

export const LAYOUT = computeLayout();
