// This file is part of example-helikia.
// SPDX-License-Identifier: Apache-2.0
//
// Public identifiers shared by the CLIs, tests and the browser app.
// Browser-safe: no node:* imports.
import { sha256 } from '@noble/hashes/sha2.js';
import { utf8ToBytes } from '@noble/hashes/utils.js';

/** The demo merchant (the /shop page). */
export const DEMO_SITE_NAME = 'helikia-demo-wine-shop';

/** siteId = SHA-256("helikia:site:" + name). Public: anyone can recompute a site's id from its name. */
export const siteIdOf = (name: string): Uint8Array => sha256(utf8ToBytes(`helikia:site:${name}`));

/** The current hour, the epoch `provePass` checks against block time. */
export const epochOf = (unixSeconds: number): bigint => BigInt(Math.floor(unixSeconds / 3600));
