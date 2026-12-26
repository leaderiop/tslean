---
id: T-P11-15
title: "Unions with no tag: `T | T[]`, two object types, classes, numeric, nested, optional and several tags"
phase: P11
lane: translate
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P11-14, T-P11-18]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/translate/src/unions.ts"
  - "packages/translate/src/types.ts"
  - "packages/front/test/untagged-unions.test.ts"
  - "packages/front/test/fixtures/untagged-unions/**"
  - "packages/translate/test/untagged-unions.test.ts"
  - "packages/translate/test/fixtures/untagged-unions/**"
  - "fixtures/README.md"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-15 — Unions with no tag: `T | T[]`, two object types, classes, numeric, nested, optional and several tags

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A union is a sum that is split by a test JavaScript can do.

## Why
148 declarations wait for type shapes; without them the ceiling is 254.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.6
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/types/map-type.ts`
- `packages/front/src/types/structural.ts`
- `packages/translate/src/unions.ts`
- `packages/translate/src/types.ts`

## Instructions
1. Tests in this order: `typeof`, `Array.isArray`, own key, tag of any literal type, class tag (P12).
2. Two records that overlap need the hidden rest, or the test is refused; passing the value on is always fine.
3. `a?: T | null` and shared or nested tags.

## Acceptance criteria
- [ ] the rows R-UNION of appendix E equal Node or are refused with the reason "JavaScript cannot tell them apart"
- [ ] `npx vitest run packages/front/test/untagged-unions.test.ts packages/translate/test/untagged-unions.test.ts` → exit 0, red before the change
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
