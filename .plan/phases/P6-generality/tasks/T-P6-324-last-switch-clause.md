---
id: T-P6-324
title: "The last clause of a `switch` with no `break`, and `case 2: default:`, are refused as fall-through (TSL-E235)"
phase: P6
lane: front
status: in-progress
owner: wf196-impl-T-P6-324
claimed_at: 2026-12-26T17:18Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/last-switch-clause.test.ts"
  - "packages/front/test/fixtures/last-switch-clause/**"
  - "packages/translate/test/last-switch-clause.test.ts"
  - "packages/translate/test/fixtures/last-switch-clause/**"
  - "fixtures/README.md"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/switch-default-fallthrough.test.ts"
  - "packages/front/test/fixtures/switch-default-fallthrough/input.ts"
  - "packages/front/test/mutation-stmt.test.ts"
  - "packages/front/test/fixtures/mutation-stmt/input.ts"
  - "packages/translate/test/loops.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-422
---

# T-P6-324 — The last clause of a `switch` with no `break`, and `case 2: default:`, are refused as fall-through (TSL-E235)

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A clause that has nothing to fall into, and labels that share a body, extract.

## Why
The last clause is tested like the others.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.3
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/front/src/lower/stmt.ts`

## Instructions
1. Red first: a last `case`, a last `default`, `default` in the middle, grouped labels with `default` before and after.
2. Real fall-through stays refused here; it is P9's.

## Acceptance criteria
- [ ] the forms equal Node for every label and for a value with no label
- [ ] `npx vitest run packages/front/test/last-switch-clause.test.ts packages/translate/test/last-switch-clause.test.ts` → exit 0, red before the change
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
