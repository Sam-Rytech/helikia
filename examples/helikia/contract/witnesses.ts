// This file is part of example-helikia.
// Copyright (C) Midnight Foundation
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// You may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
// https://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

// TypeScript implementations of the contract's witnesses: the private inputs
// that never leave the holder's (or admin's) machine. Each witness receives a
// WitnessContext and returns a tuple [nextPrivateState, value].
//
// Runs in the browser too (the wallet page), so no node:* imports here.
import { type Ledger, type Witnesses } from './managed/helikia/contract/index.js';
import { type WitnessContext } from '@midnight-ntwrk/midnight-js-protocol/v9/compact-runtime';

/**
 * The parts of a test mdoc the proof needs (issuer/credential.ts
 * `parseCredential` produces exactly this shape from a creds/*.json file).
 */
export type HelikiaCredential = {
  /** COSE Sig_structure bytes, SIG_LEN (508) long: what the issuer signed. */
  readonly sigStructure: Uint8Array;
  /** ES256 signature, r and s as big-endian integers. */
  readonly signature: { readonly r: bigint; readonly s: bigint };
  /** The issuer's (Document Signer's) P-256 public key. */
  readonly issuerPub: { readonly x: bigint; readonly y: bigint };
  /** IssuerSignedItemBytes of age_over_18, ITEM_LEN (100) long. */
  readonly ageItem: Uint8Array;
};

/**
 * One private state per role. The admin holds the secret whose hash is
 * `adminPk`; a holder holds their credential. Either may be absent, and a
 * witness that needs a missing one throws before anything is proved.
 */
export type HelikiaPrivateState = {
  readonly adminSecret?: Uint8Array;
  readonly credential?: HelikiaCredential;
};

export const createHelikiaPrivateState = (
  opts: { adminSecret?: Uint8Array; credential?: HelikiaCredential } = {},
): HelikiaPrivateState => {
  if (opts.adminSecret !== undefined && opts.adminSecret.length !== 32) throw new Error('adminSecret must be 32 bytes');
  return {
    ...(opts.adminSecret === undefined ? {} : { adminSecret: opts.adminSecret }),
    ...(opts.credential === undefined ? {} : { credential: opts.credential }),
  };
};

const need = <T>(v: T | undefined, what: string): T => {
  if (v === undefined) throw new Error(`No ${what} in private state`);
  return v;
};

// @generated-stub begin witnesses sha=edited
export const witnesses: Witnesses<HelikiaPrivateState> = {
  adminSecret: ({ privateState }) => [privateState, need(privateState.adminSecret, 'admin secret')],
  sigStructure: ({ privateState }) => [privateState, need(privateState.credential, 'credential').sigStructure],
  issuerSig: ({ privateState }) => {
    const { r, s } = need(privateState.credential, 'credential').signature;
    return [privateState, { r, s }];
  },
  // The runtime Secp256r1Point is { x, y, identity }; an issuer key is never
  // the point at infinity.
  issuerKey: ({ privateState }) => {
    const { x, y } = need(privateState.credential, 'credential').issuerPub;
    return [privateState, { x, y, identity: false }];
  },
  // Looked up in the issuers tree of the ledger state the circuit runs
  // against, so the path always matches the root `provePass` checks.
  issuerPath: ({ privateState, ledger }, leaf) => {
    const path = ledger.issuers.findPathForLeaf(leaf);
    if (path === undefined) throw new Error('Issuer is not on the trust list');
    return [privateState, path];
  },
  ageItem: ({ privateState }) => [privateState, need(privateState.credential, 'credential').ageItem],
};
// @generated-stub end witnesses

export type { Ledger, Witnesses, WitnessContext };
