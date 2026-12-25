---
id: T-P6-173
title: "`Array.isArray(xs[0]) ? xs[0].length : 0` over `unknown[]`, and the same over a tuple member of type `unknown`, is refused TSL-E100"
phase: P6
lane: front
status: claimed
owner: wf161-impl-T-P6-173
claimed_at: 2026-12-25T04:03Z
size: S
priority: normal
depends_on: [T-P6-149]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/unknown-element-is-array.test.ts"
  - "packages/front/test/fixtures/unknown-element-is-array/**"
  - "packages/translate/test/unknown-tuple-member-narrowing.test.ts"
  - "packages/translate/test/fixtures/unknown-tuple-member-narrowing/**"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/unknown-holder-panic/input.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-173 — `Array.isArray` narrows an element of `unknown` values where it is read

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf153-impl-T-P6-149`, who met it in the fixture of T-P6-149.

## Goal
An element of `unknown[]`, and a tuple member of type `unknown`, tested by `Array.isArray` and read in place, lowers as a list of `unknown` values, as a parameter and a record field do.

## Why
The checker types the narrowed read `any[]`. The front end knows it for a local and for a field of a record (`yieldsUnknownElements`, `carrierFieldDeclared`), not for an index read. Measured on the branch of T-P6-149:

```ts
export function inPlaceTuple(t: [unknown, string]): number { return Array.isArray(t[0]) ? t[0].length : -1 } // refused TSL-E100
export function inPlaceArray(xs: unknown[]): number { return Array.isArray(xs[0]) ? xs[0].length : -1 }       // refused TSL-E100
export function param(x: unknown): number { return Array.isArray(x) ? x.length : -1 }                          // extracted
export function field(h: { readonly v: unknown }): number { return Array.isArray(h.v) ? h.v.length : -1 }      // extracted
```

The refusal is loud and located. The translator already has the emission: a user predicate `v is unknown[]` on the same read is emitted (`isList` in the fixture of T-P6-149).

## Read first
- `yieldsUnknownElements`, `carrierFieldDeclared` and the narrowing of a field to `any[]` in `packages/front/src/lower/expr.ts`; T-P0-45, T-P0-79, T-P6-100, T-P6-149

## Instructions
1. Record both functions red.
2. Type the narrowed read as a list of `unknown` values when the declared type of the element, or of the member at a literal index, is `unknown`. An element declared `any` stays refused.
3. Add rows to the fixture of T-P6-149 for the emission: Node against the real Lean compiler.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/unknown-element-is-array.test.ts packages/translate/test/unknown-tuple-member-narrowing.test.ts` → exit 0, with rows for an element declared `any` that stays refused
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A computed tuple index; the emission in `packages/translate/src/`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
