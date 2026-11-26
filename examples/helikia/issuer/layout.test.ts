// Gate G2: the test-mdoc template is byte-exact and fixed-length, the off-chain
// verifier accepts good credentials and rejects each tampering, and the layout
// constants agree with the literals in contract/helikia.compact.
import { existsSync, readFileSync } from 'node:fs';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, randomBytes } from '@noble/hashes/utils.js';
import { Decoder, Tag } from 'cbor-x';
import { describe, expect, it } from 'vitest';
import { type CredentialFile, issueCredential, newIssuerKey, verifyCredential } from './credential.js';
import {
  AGE_OVER_18_TRUE_TAIL,
  DOC_TYPE,
  ITEM_LEN,
  ITEM_TAIL_HASH,
  LAYOUT,
  NAMESPACE,
  TAIL_LEN,
  TAIL_OFF,
  encodeItem,
  findAll,
} from './template.js';

const cbor = new Decoder({ mapsAsObjects: false });
const decode = (b: Uint8Array): unknown => cbor.decode(b);
/** Unwrap `#6.24(bstr .cbor x)`. */
const unwrap24 = (v: unknown): unknown => {
  expect(v).toBeInstanceOf(Tag);
  expect((v as Tag).tag).toBe(24);
  return decode((v as Tag).value as Uint8Array);
};

const issuer = newIssuerKey();
const trusted = [{ x: bytesToHex(issuer.x), y: bytesToHex(issuer.y) }];
const randName = () => 'x'.repeat(1 + Math.floor(Math.random() * 30));
const randAdultBirth = () => {
  const y = 1940 + Math.floor(Math.random() * 60);
  const m = 1 + Math.floor(Math.random() * 12);
  const d = 1 + Math.floor(Math.random() * 28);
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};
const issue = (over?: Partial<{ ageOver18: boolean; key: ReturnType<typeof newIssuerKey> }>): CredentialFile =>
  issueCredential({
    issuer: over?.key ?? issuer,
    person: { familyName: randName(), givenName: randName(), birthDate: randAdultBirth() },
    displayName: 'Test (test)',
    ...(over?.ageOver18 === undefined ? {} : { ageOver18: over.ageOver18 }),
  });

describe('age_over_18 IssuerSignedItem', () => {
  const random = randomBytes(32);
  const item = encodeItem({ digestID: 0, elementIdentifier: 'age_over_18', elementValue: true }, random);

  it('is exactly ITEM_LEN = 100 bytes with the BUILD.md 4.3 layout', () => {
    expect(item.length).toBe(ITEM_LEN);
    const expected =
      'd8185860' + // tag 24, bstr(96)
      'a4' +
      '686469676573744944' + '00' + // "digestID": 0
      '6672616e646f6d' + '5820' + bytesToHex(random) + // "random": bstr32
      '71656c656d656e744964656e746966696572' + // "elementIdentifier"
      '6b6167655f6f7665725f3138' + // "age_over_18"
      '6c656c656d656e7456616c7565' + // "elementValue"
      'f5'; // true
    expect(bytesToHex(item)).toBe(expected);
  });

  it('has the over-18 tail at TAIL_OFF and ITEM_TAIL_HASH = sha256(tail)', () => {
    expect(TAIL_OFF).toBe(74);
    expect(TAIL_LEN).toBe(26);
    expect(bytesToHex(item.slice(TAIL_OFF, TAIL_OFF + TAIL_LEN))).toBe(bytesToHex(AGE_OVER_18_TRUE_TAIL));
    expect(bytesToHex(ITEM_TAIL_HASH)).toBe(
      bytesToHex(sha256(hexToBytes('6b6167655f6f7665725f31386c656c656d656e7456616c7565f5'))),
    );
  });

  it('decodes as valid CBOR with keys in template order', () => {
    const m = unwrap24(decode(item)) as Map<unknown, unknown>;
    expect([...m.keys()]).toEqual(['digestID', 'random', 'elementIdentifier', 'elementValue']);
    expect(m.get('digestID')).toBe(0);
    expect(m.get('elementIdentifier')).toBe('age_over_18');
    expect(m.get('elementValue')).toBe(true);
  });

  it('a false item differs only in the last byte, so its tail hash differs', () => {
    const f = encodeItem({ digestID: 0, elementIdentifier: 'age_over_18', elementValue: false }, random);
    expect(f.length).toBe(ITEM_LEN);
    expect(f[ITEM_LEN - 1]).toBe(0xf4);
    expect(bytesToHex(sha256(f.slice(TAIL_OFF)))).not.toBe(bytesToHex(ITEM_TAIL_HASH));
  });
});

describe('20 random credentials share one layout', () => {
  const creds = Array.from({ length: 20 }, () => issue());

  it(`SIG_LEN = ${LAYOUT.SIG_LEN} and DIGEST_OFF = ${LAYOUT.DIGEST_OFF} for every credential`, () => {
    for (const c of creds) {
      const msg = hexToBytes(c.sigStructure);
      const item = hexToBytes(c.ageItem);
      expect(msg.length).toBe(LAYOUT.SIG_LEN);
      expect(item.length).toBe(ITEM_LEN);
      expect(findAll(msg, sha256(item))).toEqual([LAYOUT.DIGEST_OFF]);
    }
  });

  it('Sig_structure and COSE_Sign1 decode as valid ISO 18013-5 shaped CBOR', () => {
    for (const c of creds.slice(0, 5)) {
      const s = decode(hexToBytes(c.sigStructure)) as unknown[];
      expect(s.length).toBe(4);
      expect(s[0]).toBe('Signature1');
      expect(bytesToHex(s[1] as Uint8Array)).toBe('a10126');
      expect((s[2] as Uint8Array).length).toBe(0);
      const mso = unwrap24(decode(s[3] as Uint8Array)) as Map<string, unknown>;
      expect([...mso.keys()]).toEqual([
        'version',
        'digestAlgorithm',
        'valueDigests',
        'deviceKeyInfo',
        'docType',
        'validityInfo',
      ]);
      expect(mso.get('docType')).toBe(DOC_TYPE);
      const digests = (mso.get('valueDigests') as Map<string, Map<number, Uint8Array>>).get(NAMESPACE)!;
      expect([...digests.keys()]).toEqual([0, 1, 2, 3, 4]);
      expect(bytesToHex(digests.get(0)!)).toBe(bytesToHex(sha256(hexToBytes(c.ageItem))));
      for (const [k, v] of Object.entries(c.otherItems)) {
        expect([...digests.values()].map((d) => bytesToHex(d))).toContain(bytesToHex(sha256(hexToBytes(v))));
        expect(k).not.toBe('age_over_18');
      }

      const cose = decode(hexToBytes(c.cose)) as unknown[];
      expect(cose.length).toBe(4);
      expect(bytesToHex(cose[2] as Uint8Array)).toBe(bytesToHex(s[3] as Uint8Array));
      expect(bytesToHex(cose[3] as Uint8Array)).toBe(c.signature.r + c.signature.s);
    }
  });

  it('signatures verify with WebCrypto too (independent ES256 implementation)', async () => {
    const key = await crypto.subtle.importKey(
      'raw',
      hexToBytes(`04${trusted[0]!.x}${trusted[0]!.y}`),
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );
    for (const c of creds.slice(0, 5)) {
      const ok = await crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        key,
        hexToBytes(c.signature.r + c.signature.s),
        hexToBytes(c.sigStructure),
      );
      expect(ok).toBe(true);
    }
  });
});

describe('off-chain verifier (mirrors provePass checks)', () => {
  const good = issue();
  const flip = (hex: string, byteIndex: number): string => {
    const b = hexToBytes(hex);
    b[byteIndex] = b[byteIndex]! ^ 0x01;
    return bytesToHex(b);
  };
  const v = (c: CredentialFile) => verifyCredential(c, { trusted });

  it('accepts a good credential', () => {
    expect(v(good)).toEqual({ ok: true });
  });
  it('rejects a key not on the trust list', () => {
    expect(v(issue({ key: newIssuerKey() }))).toEqual({ ok: false, reason: 'Untrusted issuer' });
  });
  it('rejects a tampered ageItem (byte inside random)', () => {
    expect(v({ ...good, ageItem: flip(good.ageItem, 30) })).toEqual({ ok: false, reason: 'Item not signed by issuer' });
  });
  it('rejects an age_over_18 = false item', () => {
    expect(v(issue({ ageOver18: false }))).toEqual({ ok: false, reason: 'Not an over-18 item' });
  });
  it('rejects a Sig_structure altered outside the digest', () => {
    const i = LAYOUT.DIGEST_OFF > 40 ? 20 : LAYOUT.DIGEST_OFF + 40;
    expect(v({ ...good, sigStructure: flip(good.sigStructure, i) })).toEqual({
      ok: false,
      reason: 'Bad issuer signature',
    });
  });
  it("rejects another credential's signature", () => {
    expect(v({ ...good, signature: issue().signature })).toEqual({ ok: false, reason: 'Bad issuer signature' });
  });
  it('rejects a wrong-length Sig_structure', () => {
    expect(v({ ...good, sigStructure: `${good.sigStructure}00` }).ok).toBe(false);
  });
});

describe('contract agrees with the issuer', () => {
  const path = new URL('../contract/helikia.compact', import.meta.url);
  const src = existsSync(path) ? readFileSync(path, 'utf8') : '';
  const hasCircuit = /witness\s+sigStructure\s*\(\s*\)/.test(src);

  it.skipIf(!hasCircuit)('helikia.compact SIG_LEN / DIGEST_OFF / ITEM_LEN / TAIL_OFF match the template', () => {
    expect(src).toMatch(new RegExp(`witness\\s+sigStructure\\s*\\(\\s*\\)\\s*:\\s*Bytes<${LAYOUT.SIG_LEN}>`));
    expect(src).toMatch(new RegExp(`witness\\s+ageItem\\s*\\(\\s*\\)\\s*:\\s*Bytes<${ITEM_LEN}>`));
    expect(src).toMatch(new RegExp(`slice<32>\\(\\s*msg\\s*,\\s*${LAYOUT.DIGEST_OFF}\\s*\\)`));
    expect(src).toMatch(new RegExp(`slice<${TAIL_LEN}>\\(\\s*item\\s*,\\s*${TAIL_OFF}\\s*\\)`));
    // every Bytes<N> used for the Sig_structure must be SIG_LEN
    for (const m of src.matchAll(/persistentHash<Bytes<(\d+)>>\(\s*msg\s*\)/g)) expect(Number(m[1])).toBe(LAYOUT.SIG_LEN);
  });
});
