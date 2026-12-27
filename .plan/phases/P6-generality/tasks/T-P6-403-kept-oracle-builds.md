---
id: T-P6-403
title: "A Lean program that was built from the same text is not built again: trial on ten test files, with a stop rule"
phase: P6
lane: process
status: claimed
owner: obj-O2
claimed_at: 2026-12-27T12:54Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "tests/generality-proofs-step.test.ts"
  - "packages/translate/test/support/lean-probe-cache.ts"
  - "packages/translate/test/lean-probe-cache.test.ts"
  - "packages/cli/test/support/kept-oracle.ts"
  - "packages/cli/test/kept-oracle.test.ts"
  - "packages/cli/test/compiled-fixpoint.test.ts"
  - "packages/cli/test/drt-class-heritage.test.ts"
  - "packages/cli/test/drt-class-type-positions.test.ts"
  - "packages/cli/test/drt-derived-field-names.test.ts"
  - "packages/cli/test/drt-generic-type-declarations.test.ts"
  - "packages/cli/test/drt-post-state.test.ts"
  - "packages/cli/test/drt-primitive-unions.test.ts"
  - "packages/cli/test/drt-record-member-union.test.ts"
  - "packages/cli/test/effect-oracle-port-data.test.ts"
  - "packages/drt/test/zone-window.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-403 — A Lean program built from the same text is not built again

> **Filed 2026-12-27 under PROTOCOL §16** by obj-O2, on the coordinator's order, after the measurements of T-P6-373 (`/home/yopu/.local/state/tslean-drafts/split-373/functions.md`).

## Goal
A. `tests/generality-proofs-step.test.ts` does not run the verify that check-step 89 runs.
B. Ten test files that build an oracle from emitted Lean text reuse the built program when everything it was made from is the same. A trial: it ends with a measured yes or no.

## Why
A test that builds Lean depends on the sources of the front end and the translator only through the Lean text. 263 of the 302 landings since 2026-12-01 that change `src` changed no TSIR golden, and 38 changed the Lean library.

## Read first
- `packages/translate/test/support/lean-probe-cache.ts` (T-P6-114): the store of Lean answers that exists. It holds the elaborations of `lean()` and no build. This task extends it; there is no second store and no second way to clean.
- T-P6-375 (`scripts/lib/test-reuse.mjs`): `TSL_TEST_FRESH=1` is the run in which no test takes the work of another.

## Instructions
1. A: keep the planted broken proof. One test shows that step 89 covers what the copy covered.
2. B, first the measure, then the code: the share of Lean in the processor time of the ten files.
3. The key holds the Lean text, every library module it imports, the Lean version, the options, the environment of the compiler and the files the build reads. What cannot be known gives no key, and Lean runs.
4. Only a complete, successful build is kept. A failed, killed or timed-out one leaves nothing. A damaged entry is none. `TSL_TEST_FRESH=1` turns the reuse off.
5. **Stop rule:** when the ten files do not save at least half of their Lean time over the replayed landings, the negative result is handed off and nothing more is built.

## Acceptance criteria
- [ ] `npx vitest run tests/generality-proofs-step.test.ts` → exit 0, with no verify of the committed libraries in it
- [ ] `npx vitest run packages/cli/test/kept-oracle.test.ts` → exit 0, with a row each: a file edited during the build and put back, a changed setting, a new file that wins an import, an input outside the repository, a failed build, a killed one, a damaged entry, `TSL_TEST_FRESH=1`
- [ ] The handoff has the processor seconds of the ten files without the store, with an empty and with a full one, and the mean and median over the replayed landings
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- No reuse may hide a failure. A verdict about the program is asked of Lean and of Node in every run; only the building of the same program is spared.
- `ts-lean verify`, the audit and the check-steps go on running Lean: a claim rests on them.

## Out of scope
- The other test files that run Lean, the test files without a key, and the shared extraction for the front end's tests: the coordinator decides after this trial.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
