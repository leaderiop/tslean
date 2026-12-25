---
id: T-P6-160
title: "Records with no tag (tempo's `FormatStyleObj`) map to a type, not `TSL-E103`"
phase: P6
lane: front
status: in-progress
owner: wf159-impl-T-P6-160
claimed_at: 2026-12-25T02:41Z
size: M
priority: normal
depends_on: [T-P6-109]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/ownership/exact.ts"
  - "spec/components/007-ownership-tier1.md"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/fixtures/types/input.ts"
  - "packages/front/test/fixtures/literal-tag-unions/input.ts"
  - "packages/front/test/fixtures/primitive-or-record-union/input.ts"
  - ".reports/tsl/census/qadi.json"
  - "packages/front/test/mono-defaults.test.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/fixtures/union-capability/schema.ts"
  - "packages/front/test/external-and-callback-mutation.test.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/untagged-record-union.test.ts"
  - "packages/front/test/fixtures/untagged-record-union/**"
  - "packages/translate/test/untagged-record-union.test.ts"
  - "packages/translate/test/fixtures/untagged-record-union/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-discriminated-unions.md"
  - "fixtures/README.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-387
---

# T-P6-160 — records with no tag

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf147-impl-T-P6-109` (instruction 2 of T-P6-109: file the union that blocks `Format`).

## Goal
`{ date: S; time: S } | { date: S } | { time: S }`, whose members share no literal tag, has a TSIR type, alone and beside the literals and `string & {}` of T-P6-109.

## Why
It is the only thing left between tempo's `Format` and T-P6-109's rule. Measured on that branch with `extractTypeValid` over a copy of `tempo@e80e7f2`:

| Declaration | as it is | `FormatStyleObj` written as `interface { date?: FormatStyle; time?: FormatStyle }` |
|---|---|---|
| `FormatStyleObj` | `TSL-E103` | mapped |
| `Format`, `ParseOptions`, `FormatOptions` | `TSL-E117` | mapped |
| `getOffsetFormat`, `styleParts` | `TSL-E117` | `TSL-E201`, the `in` operator |
| `format`, `formatStr`, `parse` | `TSL-E117` | `TSL-E215`, an assignment |
| `parts` | `TSL-E117` | `TSL-E205`, `new RegExp` |

Four more type declarations map and no function more is extracted: the six functions each have another refusal behind this one. zod's `StringValidation` (`TSL-E117`, three records with one key each beside string literals) is the same shape.

## Read first
- `mapDiscriminatedUnion`, `mapTypeofUnion` and `mapRecordMember` in `packages/front/src/types/map-type.ts`; T-P6-108, T-P6-109; `styleParts` and `getOffsetFormat` of tempo

## Instructions
1. Decide the form, and write in the spec why it is sound. A single record of every member's fields, each optional unless every member requires it, loses that one of the members holds; and a value typed `{ date: S }` may hold a `time` of any type at run time, which the record would read as `S`. The other form keeps the members apart, told by the presence of their fields (`"date" in x`).
2. Whatever the form, a member the run-time test does not decide stays `TSL-E103`.
3. Decide with the measurement above whether the `in` operator (`TSL-E201`) belongs here or in a task of its own.
4. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/untagged-record-union.test.ts packages/translate/test/untagged-record-union.test.ts` → exit 0: Node-vs-Lean rows, a wider value at each member, and a union that stays refused
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the regenerated census; `Format` is not refused
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The refusals behind `Format`: `TSL-E215`, `TSL-E205`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
