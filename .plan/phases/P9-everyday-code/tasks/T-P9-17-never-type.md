---
id: T-P9-17
title: "`never`: `assertNever(x)` and `kind?: never`"
phase: P9
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-332]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/translate/src/types.ts"
  - "packages/front/test/never-type.test.ts"
  - "packages/front/test/fixtures/never-type/**"
  - "packages/translate/test/never-type.test.ts"
  - "packages/translate/test/fixtures/never-type/**"
  - "fixtures/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P9-17 — `never`: `assertNever(x)` and `kind?: never`

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
`never` is Lean's empty type.

## Why
No reason for the refusal exists.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.6
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/types/map-type.ts`
- `packages/translate/src/types.ts`

## Instructions
1. `assertNever` keeps its run-time branch when a cast or an unknown caller can reach it: a false value still throws.
2. `kind?: never` is a field that is absent or `undefined`.

## Acceptance criteria
- [ ] both forms equal Node, also for a false value
- [ ] `npx vitest run packages/front/test/never-type.test.ts packages/translate/test/never-type.test.ts` → exit 0, red before the change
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
