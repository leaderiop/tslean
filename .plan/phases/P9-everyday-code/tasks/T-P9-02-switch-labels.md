---
id: T-P9-02
title: "`switch` on enum members, constants, `undefined` and `true`, with real fall-through"
phase: P9
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-332, T-P6-324, T-P9-06]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/front/test/switch-labels.test.ts"
  - "packages/front/test/fixtures/switch-labels/**"
  - "packages/translate/test/switch-labels.test.ts"
  - "packages/translate/test/fixtures/switch-labels/**"
  - "fixtures/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P9-02 — `switch` on enum members, constants, `undefined` and `true`, with real fall-through

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Each label form and a fall-through extract.

## Why
Labels must be literals today.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.4 Syntax
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/lower/stmt.ts`
- `packages/translate/src/stmt.ts`

## Instructions
1. Labels are compared with `===` in source order; a label expression with an effect runs only when it is reached.
2. A clause that falls through runs the next body; write the shared tail once, so that the term does not double (T-P6-274).
3. Narrowing by `case` and by `switch (true)` is the checker's; exhaustive switches reach `never`.

## Acceptance criteria
- [ ] the forms equal Node for each label, no label and `default` in the middle
- [ ] `npx vitest run packages/front/test/switch-labels.test.ts packages/translate/test/switch-labels.test.ts` → exit 0, red before the change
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
