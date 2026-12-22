---
id: T-P6-84
title: "The thrown-type fixpoint runs until it is stable: no call chain is long enough to lose a thrown type"
phase: P6
lane: front
status: in-progress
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
- [ ] `npx vitest run packages/front/test/thrown-type-long-chain.test.ts` → exit 0: a chain of 130 functions, callers first, has the thrown type at every function; an unknown thrown type at its end is refused `TSL-E239` at a `catch` around its start; a recursive cycle ends
- [ ] Hand-applied mutant: the cap restored, killed
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Any other rule of the thrown-type analysis.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
