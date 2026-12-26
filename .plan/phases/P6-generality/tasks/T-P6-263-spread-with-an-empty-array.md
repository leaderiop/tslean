---
id: T-P6-263
title: "A record literal with a spread and an empty array (`{ ...r, kids: [] }`) is refused TSL-E116"
phase: P6
lane: front
status: claimed
owner: wf190-impl-T-P6-263
claimed_at: 2026-12-26T12:19Z
size: S
priority: normal
depends_on: [T-P6-253]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/spread-with-an-empty-array.test.ts"
  - "packages/front/test/fixtures/spread-with-an-empty-array/**"
  - "packages/translate/test/spread-with-an-empty-array.test.ts"
  - "packages/translate/test/fixtures/spread-with-an-empty-array/**"
  - "fixtures/README.md"
  - "packages/translate/test/fixtures/literal-at-a-record/refused.ts"
  - "packages/front/test/untagged-record-union.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-263 — a spread beside an empty array

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf185-impl-T-P6-242, from a fixture of T-P6-242. A refusal, no wrong value.

## Goal
A record literal with a spread is accepted wherever the same literal without one is.

## Why
```ts
export interface T { readonly kids: readonly number[]; readonly t: string }
export interface F { readonly kids: readonly number[]; readonly n: number }
export interface Q { readonly r: readonly T[]; readonly o: T; readonly n: number }
export const own = (q: F): F => ({ ...q, kids: [] })                                      // TSL-E116
export const nestedRecord = (q: Q): Q => ({ ...q, o: { kids: [], t: "" } })               // TSL-E116
export const nestedArray = (q: Q): Q => ({ ...q, r: [{ kids: [], t: "" }] })              // TSL-E116
export const noSpread = (q: Q): Q => ({ n: q.n, o: q.o, r: [{ kids: [], t: "" }] })       // accepted
```
Measured. With `kids: [1]` in place of `kids: []` the literal with a spread is accepted too. The checker types `[]` as `never[]`, which has no TSIR type. A literal without a spread then takes the record its context demands (`plainObject`, `contextualRecordFor`); the one with a spread seems not to (not traced: confirm it first).

## Read first
- `packages/front/src/lower/expr.ts`: `plainObject`, `landedRecordFor`, `contextualRecordFor`, and the lowering of an object literal with a spread

## Instructions
1. Red first: the forms above, an empty array in a tuple, one spread and several, the spread before and after the key, a parameter, an annotation and a result as the context, an optional context.
2. One rule for the record of a literal, with a spread or without. A literal with no context stays refused.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/spread-with-an-empty-array.test.ts packages/translate/test/spread-with-an-empty-array.test.ts` → exit 0, red before the fix, with rows that run in Node and in Lean
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- An empty array that no context types.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
