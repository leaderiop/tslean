---
id: T-P6-310
title: "The false theorems of the study must fail to be proved, on every commit"
phase: P6
lane: lean
status: in-progress
owner: wf196-impl-T-P6-310
claimed_at: 2026-12-26T16:15Z
size: M
priority: critical-path
depends_on: [T-P6-309]
human_gate: null
touches:
  - "packages/translate/test/false-theorems.test.ts"
  - "packages/translate/test/support/false-theorems.ts"
  - "packages/translate/test/support/unsound-programs.ts"
  - "packages/translate/test/fixtures/false-theorems/**"
  - "fixtures/README.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-310 — The false theorems of the study must fail to be proved, on every commit

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The 26 false statements that Lean accepted (25 by `verify`, one by Lean alone) are kept with their proofs, and each proof must break.

## Why
A closed program that gives the right value does not show that a statement about it is safe: four inventories said "no wrong value", and the adversarial study then proved 25 false statements with verdict pass and standard axioms only.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.1
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected


## Instructions
1. Keep each program with its theorem and its proof script. The test passes when the program is refused, or the proof no longer elaborates AND the negation or a fault is shown where that is decidable.
2. A proof can also break for an unrelated reason (a renamed definition). Guard against it: beside each false theorem keep a true one over the same definitions, which must still be proved.
3. New families go here first, red, from then on.

## Acceptance criteria
- [ ] with the fix of T-P6-293 undone by hand, the S6 rows fail
- [ ] `npx vitest run packages/translate/test/false-theorems.test.ts` → exit 0, red before the change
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
