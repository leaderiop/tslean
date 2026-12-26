---
id: T-P11-17
title: "Prototype: a record with a hidden rest, declared fields plus an unknown list of other keys"
phase: P11
lane: lean
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: [T-P6-332]
human_gate: null
touches:
  - "lean/TsLean/Tests/HiddenRest.lean"
  - ".plan/reports/P11-hidden-rest.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-17 — Prototype: a record with a hidden rest, declared fields plus an unknown list of other keys

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
We know that the weaker but true answer can be proved with, before it is built.

## Why
No tool was found that ships it, so it is the one design of the plan with no precedent. `any` (P13) and untagged unions rest on it.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.5
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered


## Instructions
1. `Object.keys(p)` contains the declared keys and possibly others, in an unknown order.
2. Try: spread of two records, rest of an object, `in`, `JSON.stringify`, equality, and a fresh literal whose rest is known to be empty.
3. Measure what it costs a function that never looks at the keys: it should cost nothing.

## Acceptance criteria
- [ ] a Lean file with the six operations and one proof each
- [ ] a verdict, with the forms that stay refused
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
