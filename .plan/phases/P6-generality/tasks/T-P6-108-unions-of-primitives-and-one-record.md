---
id: T-P6-108
title: "A union of `string`, `number` or `Date` with one record (`DateInput | FormatOptions`) maps to a sum its `typeof` and `instanceof` tests narrow"
phase: P6
lane: front
status: in-progress
owner: wf142-impl-T-P6-108
claimed_at: 2026-12-24T14:25Z
size: M
priority: normal
depends_on: [T-P6-57, T-P6-98]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/unknown-holders.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/realm.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/primitive-or-record-union.test.ts"
  - "packages/front/test/fixtures/primitive-or-record-union/**"
  - "packages/front/test/string-or-date-union.test.ts"
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/src/groups.ts"
  - "packages/tsir/test/primitive-or-record-union.test.ts"
  - "packages/tsir/test/version.test.ts"
  - "packages/tsir/test/sample.tsir.json"
  - "packages/translate/src/typeof-unions.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/test/primitive-or-record-union.test.ts"
  - "packages/translate/test/fixtures/primitive-or-record-union/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "fixtures/golden/tsir/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
  - "packages/tsir/test/typeof-union.test.ts"
  - "packages/front/test/alias-chains.test.ts"
  - "packages/front/test/panic-survivors.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/union-capability/schema.ts"
  - "packages/front/test/fixtures/types/input.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-376
---

# T-P6-108 — a union of primitives or a `Date` with one record

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf136-impl-T-P6-98` (review finding F2): the refusal of tempo's `format` behind T-P6-98.

## Goal
A union of primitive members, with or without the ES-lib `Date`, and exactly one record type is a sum in the model; `typeof x === "string"`, `typeof x === "object"` and `x instanceof Date` narrow it.

## Why
`TSL-E103`, "The union is not discriminated", at three tempo declarations: `format` (`string | Date | FormatOptions`, on T-P6-98's branch), `parse` (`string | ParseOptions`) and `formatDuration` (`number | Partial<Record<DurationUnit, number>>`). T-P6-08 (primitives), T-P6-22 (arrays of strings) and T-P6-57 (`Date`) each left a record beside them refused. Probed on that branch, all refused: `string | Opts`, `Date | Ro`, `string | Date | Opts`, whether or not the fields are `readonly`.

This alone does not extract `format`. Behind it, measured by rewriting the source: `FormatOptions.format` (`TSL-E117`, T-P6-109), `Date#toISOString` (`TSL-E214`), and the filter it hands over (`TSL-E309`, T-P6-110).

## Read first
- the union cases of `packages/front/src/types/map-type.ts`, `packages/translate/src/typeof-unions.ts`, the handoffs of T-P6-22 and T-P6-57

## Instructions
1. The static type must decide the run-time test. `string` is assignable to `{ readonly length: number }`, so a record a member primitive or `Date` is assignable to stays refused; so does a second object member with no tag.
2. Settle what `instanceof Date` answers for a value typed as the record (a `Date` with the record's fields added is assignable to it) and what `typeof x === "object"` answers for a callable one: a located reliance, as realm.7 is, or a refusal. State which in the spec.
3. `format` narrows with `typeof x === "object" && !(x instanceof Date)` and then assigns the narrowed parameter. Test that shape.
4. The `touches` list is a first guess from T-P6-57: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/primitive-or-record-union.test.ts packages/tsir/test/primitive-or-record-union.test.ts packages/translate/test/primitive-or-record-union.test.ts` → exit 0: Node-vs-Lean rows for each member under each test, and the refused unions of instruction 1
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the regenerated census; none of the three declarations is `TSL-E103` for its union
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front packages/tsir packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- A union with two or more object members and no tag; `Format` (T-P6-109).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
