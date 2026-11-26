// Test issuer CLI (gate G2). Node only.
//   npm run issue -- --name alice --out creds/alice.json [--birth 1995-03-14]
//                    [--family Doe] [--age-over-18 false] [--key issuer/.keys/ds.json]
// The default key (issuer/.keys/ds.json, gitignored) is created on first use and its
// public half written to issuer/ds.pub.json. Any other --key is treated as an
// untrusted ("rogue") issuer for trap tests: created if missing, never published.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';
import { type IssuerKey, issueCredential, issuerKeyFromSecret, newIssuerKey } from './credential.js';
import { ITEM_LEN, ITEM_TAIL_HASH, LAYOUT, TAIL_LEN, TAIL_OFF } from './template.js';

export const DEFAULT_KEY = 'issuer/.keys/ds.json';
export const PUB_FILE = 'issuer/ds.pub.json';

export function loadOrCreateKey(path: string): { key: IssuerKey; created: boolean } {
  const abs = resolve(path);
  if (existsSync(abs)) {
    const j = JSON.parse(readFileSync(abs, 'utf8')) as { secret: string };
    return { key: issuerKeyFromSecret(hexToBytes(j.secret)), created: false };
  }
  const key = newIssuerKey();
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, `${JSON.stringify({ secret: bytesToHex(key.secret) }, null, 2)}\n`, { mode: 0o600 });
  return { key, created: true };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function main(): void {
  const { values } = parseArgs({
    options: {
      name: { type: 'string' },
      out: { type: 'string' },
      birth: { type: 'string', default: '1995-03-14' },
      family: { type: 'string', default: 'Testperson' },
      'age-over-18': { type: 'string' },
      key: { type: 'string', default: DEFAULT_KEY },
    },
  });
  if (!values.name) throw new Error('--name is required');
  const out = values.out ?? `creds/${values.name}.json`;
  const keyPath = values.key ?? DEFAULT_KEY;
  const isDefault = resolve(keyPath) === resolve(DEFAULT_KEY);

  const { key, created } = loadOrCreateKey(keyPath);
  if (isDefault) {
    writeFileSync(resolve(PUB_FILE), `${JSON.stringify({ x: bytesToHex(key.x), y: bytesToHex(key.y) }, null, 2)}\n`);
  }

  const override = values['age-over-18'];
  const cred = issueCredential({
    issuer: key,
    person: { familyName: values.family ?? 'Testperson', givenName: cap(values.name), birthDate: values.birth ?? '1995-03-14' },
    displayName: `${cap(values.name)} (test)`,
    ...(override === undefined ? {} : { ageOver18: override === 'true' }),
  });

  mkdirSync(dirname(resolve(out)), { recursive: true });
  writeFileSync(resolve(out), `${JSON.stringify(cred, null, 2)}\n`);

  const sigLen = cred.sigStructure.length / 2;
  console.log(`issuer key   ${keyPath}${created ? ' (new)' : ''}${isDefault ? ` -> ${PUB_FILE}` : ' (untrusted)'}`);
  console.log(`wrote        ${out}`);
  console.log(`ITEM_LEN     ${ITEM_LEN}`);
  console.log(`TAIL_OFF     ${TAIL_OFF}`);
  console.log(`TAIL_LEN     ${TAIL_LEN}`);
  console.log(`SIG_LEN      ${sigLen}`);
  console.log(`DIGEST_OFF   ${LAYOUT.DIGEST_OFF}`);
  console.log(`itemTailHash ${bytesToHex(ITEM_TAIL_HASH)}`);
  if (sigLen !== LAYOUT.SIG_LEN) throw new Error(`SIG_LEN ${sigLen} != template ${LAYOUT.SIG_LEN}`);
}

main();
