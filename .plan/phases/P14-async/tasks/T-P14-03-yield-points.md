---
id: T-P14-03
title: "Yield points in Lean: `await` lets other code run, and facts about shared state are checked again"
phase: P14
lane: lean
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P14-01, T-P14-02, T-P12-02]
human_gate: null
touches:
  - "lean/TsLean/Async.lean"
  - "lean/TsLean/Spec.lean"
  - "lean/TsLean/Tests/Async.lean"
  - "spec/components/003-lean-core-library.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-022]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P14-03 — Yield points in Lean: `await` lets other code run, and facts about shared state are checked again

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A theorem about an async function holds for every order the event loop allows.

## Why
One job runs at a time and to its end, so a proof between two `await`s stays valid. A small Lean model of this rule passed for the study.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 3A option C
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `lean/TsLean/Spec.lean`

## Instructions
1. A pool of tasks; each segment runs whole. An invariant that each segment keeps holds in every order.
2. Other code is any code that keeps the stated invariant; the default invariant is empty.
3. No claim that the program ends: that needs a fair event loop and network.

## Acceptance criteria
- [ ] S11 has a true theorem, and the lost update can be proved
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
