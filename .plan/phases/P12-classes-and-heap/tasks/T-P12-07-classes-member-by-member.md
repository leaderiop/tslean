---
id: T-P12-07
title: "One unsupported member refuses the whole class: accept classes member by member"
phase: P12
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: [T-P12-04, T-P6-319]
human_gate: null
touches:
  - "packages/front/src/types/classes.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/classes-member-by-member.test.ts"
  - "packages/front/test/fixtures/classes-member-by-member/**"
  - "fixtures/README.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-021]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P12-07 — One unsupported member refuses the whole class: accept classes member by member

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A class with one unsupported method keeps its other methods.

## Why
36 zod classes extend one base class with async methods. This one rule could change the order of the plan more than any feature (inference, not simulated).

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.3
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/types/classes.ts`
- `packages/front/src/lower/module.ts`

## Instructions
1. Simulate it first with the study's script and publish the new bounds.
2. A call of a refused member refuses, or faults on reach, in the caller.
3. A refused member that can write fields spoils what the others assume about them: then those fields are unknown.

## Acceptance criteria
- [ ] a class with one unsupported async method keeps its other methods
- [ ] the new upper bounds are in the report of the phase
- [ ] `npx vitest run packages/front/test/classes-member-by-member.test.ts` → exit 0, red before the change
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
