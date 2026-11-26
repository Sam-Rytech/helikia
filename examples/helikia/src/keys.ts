// This file is part of example-helikia.
// SPDX-License-Identifier: Apache-2.0
//
// The admin's key file, read by the deploy (contract/deploy-args.ts) and the
// admin CLI (scripts/admin.ts). It holds a secret: written with mode 0600
// under examples/helikia/.helikia/ (gitignored), or HELIKIA_KEYS_DIR.
//
//   admin.json  { secretKey }  the contract admin secret; adminPk = adminKey(secretKey)
//
// Node only (the browser never needs the admin secret).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { fromHex, toHex } from '@midnight-ntwrk/midnight-js-utils';

export const keysDir = (): string =>
  process.env['HELIKIA_KEYS_DIR'] ?? fileURLToPath(new URL('../.helikia/', import.meta.url));

export type AdminKeys = { secretKey: Uint8Array };

const adminFile = () => path.join(keysDir(), 'admin.json');

export function createAdminKeys(overwrite = false): { keys: AdminKeys; file: string } {
  const f = adminFile();
  if (fs.existsSync(f) && !overwrite) throw new Error(`${f} already exists; pass --force to replace it (the old key is lost)`);
  const keys = { secretKey: new Uint8Array(randomBytes(32)) };
  fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 });
  fs.writeFileSync(f, `${JSON.stringify({ secretKey: toHex(keys.secretKey) }, null, 2)}\n`, { mode: 0o600 });
  return { keys, file: f };
}

export function readAdminKeys(): AdminKeys {
  const f = adminFile();
  if (!fs.existsSync(f)) throw new Error(`No ${f}. Run \`npm run admin -- keygen\` first.`);
  const json = JSON.parse(fs.readFileSync(f, 'utf8')) as { secretKey: string };
  const secretKey = fromHex(json.secretKey);
  if (secretKey.length !== 32) throw new Error(`${f}: secretKey must be 32 bytes`);
  return { secretKey };
}

/** Reads the admin keys, creating them on first use (the deploy does this). */
export function readOrCreateAdminKeys(): AdminKeys {
  return fs.existsSync(adminFile()) ? readAdminKeys() : createAdminKeys().keys;
}
