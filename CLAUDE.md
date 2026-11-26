# Helikia — instructions for Claude Code

Helikia: prove "over 18" from an ISO 18013-5-shaped mobile ID credential, verified in-circuit on Midnight (Ledger 9), without revealing anything else. Entry for the Midnight Buildathon (AKINDO) Wave 3, **deadline Mon 30 Nov 2026, 16:00 WAT; submit by 12:00 WAT**.

## Read in this order
1. `BUILD.md` — the build spec. **It overrides `ARCHITECTURE.md` where they differ** (see its section 0).
2. `PROGRESS.md` — gates G1–G4 and the day plan. Work one gate at a time.
3. `ARCHITECTURE.md` — the why, threat model, rubric.
4. Root `AGENTS.md`, `docs/compact-gotchas.md`, `docs/patterns.md`, and `examples/voting/` before writing any Compact.

## Rules
- **Don't trust memory for Midnight/Compact APIs.** Verify against the compiled output (`contract/managed/`), the green examples in `examples/`, and the compiler's errors. Compiling is not proof; tests must run.
- **Never bump pins**: Compact 0.36.1, Midnight.js 5.0.1, Wallet SDK 2.0.1, Node 22, npm 11, or the root `overrides`.
- `contract/witnesses.ts` runs in the browser, so no `node:*` imports there.
- Never commit `.env.*` (except `.example`), `midnight-level-db/`, `.wallet-state/`, or `issuer/.keys/`.
- Every circuit guard gets a negative sim test that asserts the exact error message.
- `SIG_LEN` and `DIGEST_OFF` in `helikia.compact` must match what `npm run issue` prints; `issuer/layout.test.ts` enforces it.
- When a gate passes, paste the evidence (command output, tx hash, proof time) under "Gate evidence" in `PROGRESS.md` and tick the boxes. When a gate fails or scope changes, add a row to "Decisions made".
- Commit after each green step with a clear message.

## Commands (from `examples/helikia`)
```bash
npm run compile:fast && npm run typecheck && npm run test:sim   # fast loop, no Docker
npm run issue -- --name alice --out creds/alice.json            # test credential
npm run compile                                                 # full keys (G1)
npm run validate -- --keep-net                                  # local devnet end-to-end (G3)
npm run deploy:preprod                                          # G4 (needs .env.preprod)
```
