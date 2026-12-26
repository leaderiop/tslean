---
id: T-P6-283
title: "A field that nested object literals give twice (`{ ...{ ...o, b: x }, b: y }`) is emitted twice in one structure update, and the module fails in Lean"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/field-given-twice.test.ts"
  - "packages/front/test/fixtures/field-given-twice/**"
  - "packages/translate/test/field-given-twice.test.ts"
  - "packages/translate/test/fixtures/field-given-twice/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-283 — a field that nested object literals give twice

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by `wf185-impl-T-P6-227`, which met it in a generated probe. It is loud, never a wrong value, and older than T-P6-227.

## Goal
An object literal that spreads object literals is the record JavaScript builds, whatever fields they share.

## Why
```ts
type R = { readonly a: number; readonly b: boolean }
export function i(o: R, x: boolean): R { return { ...{ ...o, b: x }, b: !x } }
export function h(o: R, x: boolean): R { return { ...o, ...{ b: x }, ...{ b: !x } } }
```

Both are extracted and emitted as `{ o with b := x, b := (!x) }`. Lean answers ``field `b` has already been specified``, so the whole module fails. `lowerObjectLiteral` flattens the literals it spreads into one list of sources, and joins the fields of them all in the `fields` of one `spreadUpdate`: a name may come twice. TypeScript refuses the direct form (`{ ...o, b: x, b: y }`, TS1117, and TS2783 for a property a later spread replaces), so only nested literals reach it.

## Read first
- `lowerObjectLiteral`, `collectSources`, `spreadSources` and `isTotalPure` in `packages/front/src/lower/expr.ts`; the `spreadUpdate` and `spreadMerge` cases of `packages/translate/src/expr.ts`; `ExprField` in `packages/tsir/src/schema.ts`

## Instructions
1. Record the failure red: the two functions above, a field given three times, one given before and after the base, and the same in a literal with no other spread (`{ ...{ a: 1, b: x }, b: y }`) and in a `spreadMerge`.
2. A field has one value in TSIR: the last one given, in the place of the first in the key order (ECMA-262 §7.3.7). The value it replaces is still evaluated by JavaScript: drop it only when `isTotalPure` says that nobody can tell, and keep its evaluation, or refuse, when it may fail or throw.
3. Decide whether the validator of TSIR should reject a field name given twice, so that the next producer cannot do this.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/field-given-twice.test.ts packages/translate/test/field-given-twice.test.ts` → exit 0, red before the fix: the TSIR of each form, and Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The order of the keys of a record: a Lean structure has none.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
