---
id: T-P6-98
title: "A function type written alike in each signature of an overload set is one type: `format` of tempo"
phase: P6
lane: front
status: in-progress
owner: wf136-impl-T-P6-98
claimed_at: 2026-12-23T15:47Z
size: S
priority: normal
depends_on: [T-P6-93]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/overload-function-types.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/overloaded-functions.test.ts"
  - "packages/front/test/fixtures/overloaded-functions/refused/input.ts"
  - ".reports/tsl/census/generality/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-375
---

# T-P6-98 — function types written in each signature

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf134-impl-T-P6-93`.

## Goal
An overload set whose signatures each write the same function type (`partFilter?: (part: Part) => boolean`) is not refused for it.

## Why
`overloadGap` compares types by the checker's identity, and a type literal is a new type wherever it is written. Since T-P6-93 that is the refusal of tempo's `format` (`TSL-E230`, "written alike but two types to the checker"); the source is upstream's, so naming the type is no option there. Its next refusal is `TSL-E103` (`DateInput | FormatOptions` is not discriminated), so this task alone does not extract it.

## Read first
- `packages/front/src/lower/module.ts` (`overloadGap`, `foreignArguments`), the handoffs of T-P6-85 (F3) and T-P6-93

## Instructions
1. Two anonymous function types with one call signature each, no construct signature, no property and no type parameter are the same type when their parameters (count, optionality, rest) and results are, by identity. Assignability both ways is not enough (it is not transitive, and `any` passes).
2. An object literal type maps to a declaration of its own per site: leave it refused, or prove the mapped types agree.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/overload-function-types.test.ts packages/front/test/overloaded-functions.test.ts` → exit 0: the filter parameter of `format`, optional and not, and pairs that differ in one parameter, the result, optionality or a rest (refused)
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 on the committed (regenerated when changed) census
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- `DateInput | FormatOptions`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
