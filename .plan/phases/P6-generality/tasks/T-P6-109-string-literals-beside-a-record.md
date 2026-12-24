---
id: T-P6-109
title: "A union of string literals, `string & {}` and one record (tempo's `Format`) maps to a sum, not `TSL-E117`"
phase: P6
lane: front
status: in-progress
owner: wf147-impl-T-P6-109
claimed_at: 2026-12-24T22:48Z
size: S
priority: normal
depends_on: [T-P6-108]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/brand.ts"
  - "packages/front/test/literal-or-record-union.test.ts"
  - "packages/front/test/fixtures/literal-or-record-union/**"
  - "packages/front/test/primitive-or-record-union.test.ts"
  - "packages/front/test/fixtures/primitive-or-record-union/input.ts"
  - "packages/front/test/number-literal-unions.test.ts"
  - "packages/front/test/fixtures/number-literal-unions/mixed.ts"
  - "packages/front/test/branded-string-intersection.test.ts"
  - "packages/front/test/fixtures/branded-string-intersection/refused.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/translate/test/literal-or-record-union.test.ts"
  - "packages/translate/test/fixtures/literal-or-record-union/**"
  - "fixtures/README.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-discriminated-unions.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-381
---

# T-P6-109 — string literals beside a record

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf136-impl-T-P6-98`, which met it behind `TSL-E103` while measuring review finding F2.

## Goal
`type Format = FormatStyle | FormatStyleObj | (string & {})` maps to the sum T-P6-108 gives `string | FormatStyleObj`.

## Why
`TSL-E117`, "union mixes literal and object members", at seven tempo declarations: `Format`, `ParseOptions`, `FormatOptions`, `getOffsetFormat`, `formatStr`, `parts` and `styleParts`. `format` takes a `Format` and a `FormatOptions`, so it stays refused without this. `FormatStyleObj` is itself `TSL-E103` (its two members have no common tag), so `Format` may need that settled too; measure it first.

## Read first
- the `TSL-E117` site and the literal unions of `packages/front/src/types/map-type.ts`, T-P6-21, T-P6-108

## Instructions
1. Read the literals, and `string & {}`, at the model of their primitive, as a union of literals alone is read where no exhaustive match needs them, and hand the result to T-P6-108's rule.
2. If `FormatStyleObj` blocks it, record the measurement and file that union separately.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/literal-or-record-union.test.ts` → exit 0: literals of one kind, of two kinds, with and without `string & {}`, and a union that stays refused
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the regenerated census
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Two object members with no tag.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
