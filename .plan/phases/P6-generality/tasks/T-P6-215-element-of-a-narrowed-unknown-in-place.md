---
id: T-P6-215
title: "`Array.isArray(v) ? show(v[0]) : \"\"` is refused TSL-E100: an element of a narrowed `unknown` value is no `unknown` value"
phase: P6
lane: front
status: claimed
owner: wf184-impl-T-P6-215
claimed_at: 2026-12-26T02:30Z
size: S
priority: normal
depends_on: [T-P6-206, T-P6-217, T-P6-237]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/element-of-narrowed-unknown.test.ts"
  - "packages/front/test/fixtures/element-of-narrowed-unknown/**"
  - "packages/translate/test/element-of-narrowed-unknown.test.ts"
  - "packages/translate/test/fixtures/element-of-narrowed-unknown/**"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/test/unknown-element-is-array.test.ts"
  - "packages/front/test/fixtures/unknown-element-is-array/input.ts"
  - "packages/front/test/fixtures/unknown-element-is-array/refused.ts"
  - "packages/translate/test/named-unknown-list.test.ts"
  - "packages/translate/test/fixtures/named-unknown-list/refused.ts"
  - "packages/translate/test/fixtures/named-unknown-list/input.ts"
  - "packages/translate/test/unknown-element-after-nil-test.test.ts"
  - "packages/translate/test/fixtures/unknown-element-after-nil-test/refused.ts"
  - "packages/translate/test/fixtures/unknown-element-after-nil-test/input.ts"
  - "packages/translate/test/unknown-element-names.test.ts"
  - "packages/translate/test/fixtures/unknown-element-names/input.ts"
  - "packages/translate/test/unknown-element-nil-test.test.ts"
  - "packages/translate/test/fixtures/unknown-element-nil-test/refused.ts"
  - "packages/translate/test/fixtures/unknown-element-nil-test/input.ts"
  - "packages/translate/test/unknown-inside-literals.test.ts"
  - "packages/translate/test/fixtures/unknown-inside-literals/refused.ts"
  - "packages/translate/test/fixtures/unknown-inside-literals/input.ts"
  - "packages/translate/test/unknown-tuple-member-narrowing.test.ts"
  - "packages/translate/test/fixtures/unknown-tuple-member-narrowing/refused.ts"
  - "packages/translate/test/fixtures/unknown-tuple-member-narrowing/input.ts"
  - "packages/translate/test/fixtures/unknown-element-names/unchecked/input.ts"
  - ".reports/tsl/census/generality/**"
  - "packages/front/test/fixtures/unknown-holder-panic/input.ts"
  - "fixtures/README.md"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/translate/test/present-by-claimed-intersection.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-215 — element of a narrowed unknown in place

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf176-impl-T-P6-210: found by the probe of that task, with no `?.` in play unless said. Loud: a located refusal.

## Goal
An element of an `unknown` value that `Array.isArray` narrowed is an `unknown` value wherever it is used.

## Why
```ts
function show(v: unknown): string { return typeof v === "string" ? v : typeof v }
export function read(v: unknown): string { return Array.isArray(v) ? show(v[0]) : "no" }
```
is refused: "`any` reached through another declaration". The same for `e.v[0]` and `xs[0][0]`. The checker narrows to `any[]`, whose element it types `any`; the front takes the narrowed list for a list of `unknown` values (its length, a `for…of` over it and its callbacks are accepted), but not an element read of it: `v[0] === null` is refused too.

Two more reads that hold the checker's `any` in the same way (added 2026-12-25 by wf177-impl-T-P6-214, TSL-E100 at the parameter `x` of the last callback):

```ts
v.filter((x) => x !== null).map((x) => show(x))          // `v`, `e.v` or `Object.values(e.v)`, a list that `filter` gives back
typeof xs[0] === "object" && xs[0] !== null ? Object.values(xs[0]).map((x) => show(x)) : []   // accepted for `v` and for `e.v`
```

In the second the element itself is lowered at the checker's `object`, not as the carrier (`unknownReadType` reads a name and a field, never an element).

## Read first
- `packages/front/src/lower/expr.ts`: `unknownReadType`, `narrowedUnknownElement`, `carrierFieldDeclared`, `lowerElementAccess`
- `packages/front/test/fixtures/unknown-element-is-array/refused.ts`: what is refused on purpose (an element declared `any`)

## Instructions
1. Red first: a local, a parameter, a field and an element, each narrowed, whose element is passed, bound, returned and tested. The two reads added to the Why too.
2. Type the element by the receiver, a list of `unknown` values. An element declared `any` keeps its refusal.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/element-of-narrowed-unknown.test.ts packages/translate/test/element-of-narrowed-unknown.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form of instruction 1 that is admitted
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The reads of a list and of a record field through `?.` (T-P6-210).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
