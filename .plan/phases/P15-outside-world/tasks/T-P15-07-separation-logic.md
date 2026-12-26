---
id: T-P15-07
title: "Separation logic for linked structures"
phase: P15
lane: lean
status: needs-human
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P12-03]
human_gate: H-21
touches:
  - "lean/TsLean/Separation.lean"
  - ".plan/reports/P15-separation-logic.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P15-07 — Separation logic for linked structures

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A user can prove a property of a linked list or a tree with shared nodes.

## Why
Needed only when a user must prove such a thing. Lean's `vcgen` has a demonstration, not a library.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.2 step D
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered


## Instructions
1. Compare the `vcgen` demonstration and Iris-Lean on list reversal in our heap.
2. Build the smaller one that works.

## Acceptance criteria
- [ ] in-place list reversal is proved from emitted code
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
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
