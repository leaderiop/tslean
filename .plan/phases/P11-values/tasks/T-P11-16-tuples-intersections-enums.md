---
id: T-P11-16
title: "Tuples with optional and rest members, intersections, number brands, numeric and flag enums"
phase: P11
lane: translate
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P11-14]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/brand.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/front/test/tuples-intersections-enums.test.ts"
  - "packages/front/test/fixtures/tuples-intersections-enums/**"
  - "packages/translate/test/tuples-intersections-enums.test.ts"
  - "packages/translate/test/fixtures/tuples-intersections-enums/**"
  - "fixtures/README.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-16 — Tuples with optional and rest members, intersections, number brands, numeric and flag enums

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The remaining type shapes have a Lean form.

## Why
Rows R-TUPLE and R-ENUM of appendix E.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.6
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/types/map-type.ts`
- `packages/front/src/types/brand.ts`
- `packages/translate/src/types.ts`
- `packages/translate/src/type-decls.ts`

## Instructions
1. A tuple whose members have one type may be read as a list, never written as one (S1).
2. An intersection of records is one record; of a primitive and a record a brand; of unions the union of the fitting pairs.
3. A numeric enum is a number with a membership test: any number can be assigned to it in some forms. Flags are bit operations.
4. Unsound program 13 (number to enum) becomes a live row, and the red samples of T-P6-280 and T-P6-289 are rows of this task.

## Acceptance criteria
- [ ] the rows equal Node
- [ ] `E[99 as E]` is `undefined` or faults
- [ ] `npx vitest run packages/front/test/tuples-intersections-enums.test.ts packages/translate/test/tuples-intersections-enums.test.ts` → exit 0, red before the change
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
