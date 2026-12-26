---
id: T-P15-05
title: "Study: a fixed list of decorators, and `using`"
phase: P15
lane: evidence
status: needs-human
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P12-06]
human_gate: H-21
touches:
  - ".plan/reports/P15-decorators-using.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P15-05 — Study: a fixed list of decorators, and `using`

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
We know the design for both.

## Why
A decorator runs at load and may replace the class. `using` was not studied.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 5.1, phase 8
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered


## Instructions
1. NestJS decorators only record metadata: a list by declaration origin that says so.
2. `using` is a `finally` with a call, in reverse order, with `SuppressedError`.
3. End with tasks.

## Acceptance criteria
- [ ] a memo with the NestJS service of the application corpus as example
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Start condition
This task starts when the owner or a user asks for it (H-21). It is not picked up by itself.

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
