---
id: T-P11-29
title: "A second judge beside Node: Tarski's JavaScript semantics in Lean"
phase: P11
lane: drt
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P11-01, T-P11-05]
human_gate: null
touches:
  - ".plan/reports/P11-second-judge.md"
  - "scripts/second-judge.mjs"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-29 — A second judge beside Node: Tarski's JavaScript semantics in Lean

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Our Lean definitions are compared with another formal semantics, not only with test inputs.

## Why
Thales checks each generated definition against Tarski, which passes 14,420 of 25,940 listed Test262 tests (the authors' number).

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.11
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered


## Instructions
1. Run it as a separate process at first: it uses another Lean version.
2. Start with the corpus functions with no inputs, then the generated inputs of the DRT.
3. Report whether an equality proof per declaration is within reach; propose the task if so.

## Acceptance criteria
- [ ] a table of agreements, differences and what Tarski cannot run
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
