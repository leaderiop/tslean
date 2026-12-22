---
id: T-P6-84
title: "The thrown-type fixpoint runs until it is stable: no call chain is long enough to lose a thrown type"
phase: P6
lane: front
status: review
owner: wf132-impl-T-P6-84
claimed_at: 2026-12-22T23:24Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/throws.ts"
  - "packages/front/test/thrown-type-long-chain.test.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null
---

# T-P6-84 — the thrown-type fixpoint stops after 100 rounds

> **Filed 2026-12-22 under PROTOCOL §6 step 5** by `wf131-impl-T-P6-82`, from T-P6-82's audit of the bounded walks of `packages/front/src` (its instruction 4).

## Goal
`analyzeThrownTypes` gives a function every type its callees throw, whatever the length of the call chain.

## Why
`packages/front/src/throws.ts` loops `while (changed && guard < 100)` and discards both variables afterwards. One round carries a thrown type one call up a chain declared callers first, so the types of a longer chain are lost without a diagnostic.

Measured with a scratch project on T-P6-82's branch (`throws.ts` is the same as on `main`): `f0` calls `f1` … `f129` calls `boom`, which throws `"boom"`. `f29` to `f129` have `throws: "boom"`; `f0` to `f28` have `throws: null` while their `effects.throws` is `true`. The `TSL-E239` rule (a `catch` over an unknown thrown type) reads the same sets, so by reading the code it misses such a chain too (not measured).

## Read first
- `packages/front/src/throws.ts` (`analyzeThrownTypes`, `mergeThrown`); `packages/front/src/effects.ts` (its fixpoints have no cap)

## Instructions
1. Record the miss red, for `throws` and for `TSL-E239`.
2. Remove the cap. `mergeThrown` only adds, and the thrown types of a program are finite, so the loop ends; write that argument at the loop.
3. Check the cost on a long chain (a worklist over callers, if the rounds are too slow).

## Acceptance criteria
- [x] `npx vitest run packages/front/test/thrown-type-long-chain.test.ts` → exit 0: a chain of 130 functions, callers first, has the thrown type at every function; an unknown thrown type at its end is refused `TSL-E239` at a `catch` around its start; a recursive cycle ends
- [x] Hand-applied mutant: the cap restored, killed
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [x] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Any other rule of the thrown-type analysis.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-22T23:43Z · wf132-impl-T-P6-84 · in-progress → review
- Did: `packages/front/src/throws.ts`: the fixpoint loops `while (changed)`, with the termination argument at the loop; `guard` and the two `void` lines are gone. The order of the rounds is unchanged, so the first-seen order of the types in a `TSL-E240` message is too. New `packages/front/test/thrown-type-long-chain.test.ts` (6 tests): one extracted project (two 130-function chains, callers first, ending in a known and in an unknown thrown type; a `catch` around the start of each; a recursive pair) and synthetic programs (a chain of 1000, a cycle of 130, a self-call).
- Red first, before the fix: 5 of the 6 tests failed. `known0` to `known28` and `opaque0` to `opaque28` had no thrown type, and the `catch` over the unknown one gave no `TSL-E239`: the task's "not measured" miss is confirmed. The recursive-pair test passed before the fix too (it is the termination control).
- Cost (instruction 3; one run, scratch test, not committed), a chain declared callers first, the worst order: 130 functions 6 ms, 1000 88 ms, 2000 279 ms, 5000 2306 ms (`refineThrowEffects`, same loop shape: 3, 19, 68, 949 ms). Quadratic, but small at these sizes: no worklist.
- Acceptance:
  - `npx vitest run packages/front/test/thrown-type-long-chain.test.ts` → exit 0, 6 passed
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 53 goldens byte-identical
  - `npx vitest run packages/front` → exit 0, 192 files, 9098 passed
  - `pnpm check` exits 0 → deferred to §9 step 5
- Cheap gates: `pnpm typecheck:packages` → exit 0 (its first run failed on a `typeArgs` field in the new test, fixed in 9f718599b); `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-84` → exit 0; `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; `gen-loop-examples.mjs --check` → exit 0; `npx vitest run tests/vitest-projects.test.ts` → exit 0 (the new file starts no process)
- Check-steps: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness 71-tsir-determinism 72-tsir-goldens 73-assumptions 88-census-generality-fresh` → exit 0, each ok. Steps 74 to 76 not run: the goldens and the Lean corpus are byte-identical.
- Tree: e8c96cebe56881fbd59263cbd57c8d9ff50896ea (code at 9f718599b, before this entry); base 262fbc372
- Baseline-only: not applicable (no full check run by the implementer, §7)
- Probes: cap restored at 100 → 5 tests fail; cap at 999 → "a chain of 1000 functions keeps the type at every function" fails. 2 run, 2 killed.
- Regenerated artifacts: unchanged
- Flakes: none (the front suite ran while the 1-minute load rose to 45)
- Evidence: 9f718599b
- Deviations: none
- Open: none
- Next: T-TRK-47 waits on this task.
