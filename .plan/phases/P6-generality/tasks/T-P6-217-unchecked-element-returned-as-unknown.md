---
id: T-P6-217
title: "With `noUncheckedIndexedAccess` off, `return xs[0]` from a function that returns `unknown` is refused TSL-E246"
phase: P6
lane: front
status: in-progress
owner: wf177-impl-T-P6-217
claimed_at: 2026-12-26T00:51Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/unchecked-element-as-unknown.test.ts"
  - "packages/front/test/fixtures/unchecked-element-as-unknown/**"
  - "packages/translate/test/unchecked-element-as-unknown.test.ts"
  - "packages/translate/test/fixtures/unchecked-element-as-unknown/**"
  - "packages/front/test/unchecked-index-names.test.ts"
  - "packages/front/test/fixtures/unchecked-index-names/input.ts"
  - "packages/front/test/unchecked-index-uses.test.ts"
  - "packages/front/test/fixtures/unchecked-index-uses/input.ts"
  - "packages/front/test/unknown-element-is-array.test.ts"
  - "packages/translate/test/unknown-element-names.test.ts"
  - "packages/translate/test/fixtures/unknown-element-names/unchecked/input.ts"
  - "packages/translate/test/unknown-inside-literals.test.ts"
  - "packages/translate/test/fixtures/unknown-inside-literals/unchecked/refused.ts"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-401                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-217 — unchecked element returned as unknown

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf176-impl-T-P6-210: found by the probe of that task, with no `?.` in play unless said. Loud: a located refusal.

## Goal
With the flag off, an element read that lands at a place typed `unknown` is accepted, as it is with the flag on.

## Why
```ts
export function first(xs: unknown[]): unknown { return xs[0] }
export function name(xs: unknown[]): string { const y = xs[0]; return typeof y }
```
is refused with the flag off: "an index read whose use needs the element", and for `name` "a name bound to an index read and of `unknown` elements". `unknown` admits `undefined`, so neither use rests on the weakened type. `useTakesAbsent` asks an argument for a parameter that takes any value, and a returned value only for a `T | undefined`.

T-P6-204 admits the element of an `unknown[]` in place wherever it lands at an `unknown` place (`first` above, an arm, a member of a literal). The name (`name`) and the element of a `string[]` are left.

## Read first
- `packages/front/src/lower/expr.ts`: `uncheckedIndexReadType`, `useTakesAbsent`, `contextTakesAnyValue`, `bindsName`
- `packages/front/src/lower/stmt.ts`: `bindName`

## Instructions
1. Red first: an element of `unknown[]` and of `string[]`, returned, an arrow body, bound to a name declared `unknown` and to one with no annotation, with no nil and under `?.`.
2. Ask one question for every position: does the place take `undefined`?

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/unchecked-element-as-unknown.test.ts packages/translate/test/unchecked-element-as-unknown.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form of instruction 1 that is admitted
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The reads of a list and of a record field through `?.` (T-P6-210).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
