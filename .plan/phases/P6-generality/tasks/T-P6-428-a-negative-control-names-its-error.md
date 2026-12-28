---
id: T-P6-428
title: "A negative control passes for any reason: about 148 tests ask only that Lean's exit code is not 0, which a missing module, a broken import or a wrong path gives too"
phase: P6
lane: process
status: claimed
owner: obj-O2
claimed_at: 2026-12-27T22:01Z
size: M
priority: normal
depends_on: [T-P6-415]
human_gate: null
touches:
  - "packages/cli/test/cross-module-ref.test.ts"
  - "packages/cli/test/lean-toolchain.test.ts"
  - "packages/drt/test/**"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/translate/test/**"
  - "scripts/check-lean-seam.mjs"
  - "scripts/lib/module-loads.mjs"
  - "spec/README.md"
  - "spec/process/definitions-of-done.md"
  - "tests/differential/for-of-head.differential.test.ts"
  - "tests/stryker-lean-skip.test.ts"
  - "vitest.config.ts"
  - "spec/changes/CCR-EL-473.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-473
---

# T-P6-428 — A negative control names its error

> **Filed 2026-12-27T20:54Z under PROTOCOL §16** by obj-O2, on the coordinator's order. Starts after T-P6-419.

## Goal
A test that says "Lean rejects this" passes only when Lean rejects the probed text, at the place and for the reason the test means.

## Why
Found in the review of T-P6-415: with a `lake` that kills itself, 103 such tests passed without a word from Lean. That task made a killed Lean an error. The same form still passes when the probe imports a module that is not there, does not parse, or names a declaration that was renamed.
Counted at the tip of T-P6-415 by a pattern (the enclosing test has `status … not 0` and no positive expectation about the output): 148 of the 200 tests with that assertion, in 137 files, 144 of them in `packages/translate/test`. The pattern reads the text, so the number is near, not exact.

## Read first
- `packages/translate/test/support/lean-probe.ts` and `isVerdict` in `lean-probe-cache.ts`, `packages/cli/src/lean/adapter.ts`, `scripts/check-lean-seam.mjs`.

## Instructions
1. One helper beside `lean()`: it takes the outcome, demands an error located in the probed file, and the text of the error where the test means one.
2. Every negative control uses it. Where the error found is not the one the test means, the test was wrong: repair it, and list these in the handoff.
3. A guard refuses the bare form, with no list of exceptions at the end.

## Acceptance criteria
- [ ] The number of bare forms is 0, and the guard says so
- [ ] With one import of the probe's header misspelled, no negative control passes
- [ ] The controls that passed for another reason, by name
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
