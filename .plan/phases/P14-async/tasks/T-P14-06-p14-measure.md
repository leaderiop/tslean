---
id: T-P14-06
title: "Measure P14: the score by module and by library, and an adversarial study of what the phase accepts"
phase: P14
lane: evidence
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: [T-P14-01, T-P14-02, T-P14-03, T-P14-04, T-P13-05]
human_gate: null
touches:
  - ".plan/reports/P14-measure.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3, TSL-S2]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P14-06 — Measure P14: the score by module and by library, and an adversarial study of what the phase accepts

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The next phase starts from measured numbers, and no new false result is open.

## Why
Every bound of the study is an upper bound: std-semver had a bound of 77 values and a result of 0. New features open old holes. The bound here: at most 558 of 558 by the count of D-32, and 387 of 525 by the old one (upper bounds of the study; 558 is true by construction).

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 5 and 2.5 row 10
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered


## Instructions
1. Publish the score of D-32 by library and by module beside the bound of the study, and name what explains the distance.
2. An agent that has not worked on the phase writes about 100 programs against what it accepts now, looking for the five patterns of report section 2.1. Each false result is a `critical-path` task and an edge of this task.
3. Turn on the rows of the unsound suite whose feature the phase built.
4. Propose changes of the later phases from what was measured, as a plan commit.
5. This is the start signal for the next work, taken when the critical-path tasks are done. The exit repeats the study on the final tree, with the tasks that land later.

## Acceptance criteria
- [ ] the report has both numbers and the programs
- [ ] the expected-failure list of the unsound suite is empty
- [ ] `pnpm check` exits 0 (on the final tree)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Fixing what the measurement finds: file it.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
