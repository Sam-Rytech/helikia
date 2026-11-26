// Tiny deterministic CBOR encoder (RFC 8949) for the Helikia test issuer.
// Covers exactly what an ISO 18013-5 MSO / IssuerSignedItem needs: unsigned and
// negative ints, byte strings, text strings, arrays, maps (keys kept in the
// insertion order given), booleans and tags. Always the shortest length
// encoding, so the same input always gives the same bytes.
// Browser-safe: no node:* imports.

export class Tagged {
  constructor(
    readonly tag: number,
    readonly value: CborValue,
  ) {}
}

export type CborValue =
  | number
  | bigint
  | string
  | boolean
  | Uint8Array
  | readonly CborValue[]
  | ReadonlyMap<CborValue, CborValue>
  | Tagged;

const MAJOR_UINT = 0;
const MAJOR_NINT = 1;
const MAJOR_BSTR = 2;
const MAJOR_TSTR = 3;
const MAJOR_ARRAY = 4;
const MAJOR_MAP = 5;
const MAJOR_TAG = 6;

const utf8 = new TextEncoder();

function head(major: number, n: bigint, out: number[]): void {
  if (n < 0n) throw new Error('CBOR head argument must be non-negative');
  const m = major << 5;
  if (n < 24n) out.push(m | Number(n));
  else if (n < 0x100n) out.push(m | 24, Number(n));
  else if (n < 0x10000n) out.push(m | 25, Number(n >> 8n), Number(n & 0xffn));
  else if (n < 0x100000000n) {
    out.push(m | 26);
    for (let i = 3n; i >= 0n; i--) out.push(Number((n >> (8n * i)) & 0xffn));
  } else if (n < 0x10000000000000000n) {
    out.push(m | 27);
    for (let i = 7n; i >= 0n; i--) out.push(Number((n >> (8n * i)) & 0xffn));
  } else throw new Error('CBOR integer too large');
}

function bytes(b: Uint8Array, out: number[]): void {
  for (const x of b) out.push(x);
}

function enc(v: CborValue, out: number[]): void {
  if (typeof v === 'boolean') {
    out.push(v ? 0xf5 : 0xf4);
  } else if (typeof v === 'number' || typeof v === 'bigint') {
    if (typeof v === 'number' && !Number.isSafeInteger(v)) throw new Error(`Not an integer: ${v}`);
    const n = BigInt(v);
    if (n >= 0n) head(MAJOR_UINT, n, out);
    else head(MAJOR_NINT, -1n - n, out);
  } else if (typeof v === 'string') {
    const b = utf8.encode(v);
    head(MAJOR_TSTR, BigInt(b.length), out);
    bytes(b, out);
  } else if (v instanceof Uint8Array) {
    head(MAJOR_BSTR, BigInt(v.length), out);
    bytes(v, out);
  } else if (v instanceof Tagged) {
    head(MAJOR_TAG, BigInt(v.tag), out);
    enc(v.value, out);
  } else if (v instanceof Map) {
    head(MAJOR_MAP, BigInt(v.size), out);
    for (const [k, x] of v) {
      enc(k, out);
      enc(x, out);
    }
  } else if (Array.isArray(v)) {
    head(MAJOR_ARRAY, BigInt(v.length), out);
    for (const x of v) enc(x as CborValue, out);
  } else {
    throw new Error('Unsupported CBOR value');
  }
}

export function encode(v: CborValue): Uint8Array {
  const out: number[] = [];
  enc(v, out);
  return Uint8Array.from(out);
}

/** Map with keys in the given order (CBOR maps keep insertion order here). */
export const cmap = (...entries: [CborValue, CborValue][]): ReadonlyMap<CborValue, CborValue> =>
  new Map(entries);

/** `#6.24(bstr .cbor x)`: tag 24 over a byte string holding already-encoded CBOR. */
export const embedded = (encoded: Uint8Array): Tagged => new Tagged(24, encoded);
