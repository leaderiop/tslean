---
id: T-P6-135
title: "A union of primitives and one record (`string | Options`) has a `tsl-value/0` form, so the DRT runs the functions that take one"
phase: P6
lane: drt
status: in-progress
owner: wf147-impl-T-P6-135
claimed_at: 2026-12-24T19:34Z
size: M
priority: normal
depends_on: [T-P6-108]
human_gate: null
touches:
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/record-member-form.test.ts"
  - "packages/tsir/test/primitive-or-record-union.test.ts"
  - "packages/tsir/test/spread-calls.test.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/test/record-member-codec.test.ts"
  - "packages/translate/test/primitive-or-record-union.test.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/test/record-member-union.test.ts"
  - "packages/drt/test/fixtures/record-member-union/**"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - "fixtures/README.md"
kpis: [TSL-S3]
adrs: []
evidence: []
ccr: CCR-EL-380
---

# T-P6-135 — the value form of a record member

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf142-impl-T-P6-108`.

## Goal
`string | Options` with no `Date` member encodes as the member it holds (`{str}`, a number, `{rec}`), and the DRT generates, runs and compares it.

## Why
T-P6-108 refuses the form (`FORM_REFUSALS.recordMember`), so a function that takes or returns such a union is proven but never run against Node by the DRT. The kind of the value picks the member, so an encoding exists; a record that holds the union makes the form recursive.

## Read first
- `buildRef`, `scanDecl` and `settle` of `packages/tsir/src/value.ts`; the `typeofUnion` cases of `codec.ts`, `arbitrary.ts` (`finiteRanks`, `slotsOf`) and `compare.ts` (its excess-key walk); T-P6-08, T-P6-22

## Instructions
1. Settle the form with the declaration group of its record, and give the union a rank of its lowest member, so a recursive family has a smallest value.
2. The comparison and the excess-key walk read the record member at its record type.
3. A union with a `Date` or `bigint` member keeps its refusal.
4. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/tsir/test/record-member-form.test.ts packages/translate/test/record-member-codec.test.ts packages/drt/test/record-member-union.test.ts` → exit 0: round trips in the real compiler, a recursive family, and a seeded wrong model that diverges
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/tsir packages/translate packages/drt` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- An encoding of `Date`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
