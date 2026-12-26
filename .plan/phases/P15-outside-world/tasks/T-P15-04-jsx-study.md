---
id: T-P15-04
title: "Study: JSX as function calls"
phase: P15
lane: evidence
status: needs-human
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P14-06]
human_gate: H-21
touches:
  - ".plan/reports/P15-jsx.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P15-04 — Study: JSX as function calls

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
We know which React code can be verified, before anything is built.

## Why
JSX was not studied; its design is open.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 5.1, phase 8
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered


## Instructions
1. Take the React logic layer of the application corpus. Which functions have JSX only in their result?
2. Design: JSX is a value; the framework that renders it is a contract. Hooks are state with an order rule.
3. End with tasks, or with a reasoned no.

## Acceptance criteria
- [ ] a memo with ten real components, each with what could be proved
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
