---
id: T-P12-EXIT
title: "P12 exit: classes and shared objects"
phase: P12
lane: process
status: todo
owner: null
claimed_at: null
size: S
priority: critical-path
depends_on: [T-P12-01, T-P12-02, T-P12-03, T-P12-04, T-P12-05, T-P12-06, T-P12-07, T-P12-08, T-P12-09, T-P12-10]
human_gate: null
touches:
  - ".plan/reports/P12-exit.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P12-EXIT — P12 exit: classes and shared objects

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Every gate of KPI-GATES for P12 passes and the exit report is written.

## Why
PROTOCOL §13.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 5
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered


## Instructions
1. Repeat the adversarial study on the final tree: about 100 programs, by an agent that did not work on the phase, against everything that landed after the measure task too. A false result stops the exit.
2. Run the gates of KPI-GATES for this phase on the final tree, with the full check.
3. Flip the ADRs this phase lands from Proposed to Accepted, as the ADR catalogue says.
4. Mutation rows follow D-21 while mutation runs are deferred: report them as deferred, never as passed.

## Acceptance criteria
- [ ] every hard row of the P12 exit in KPI-GATES passes, or is waived by the owner with a recorded reason
- [ ] `pnpm check` exits 0 (on the final tree)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Fixing what the measurement finds: file it.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
