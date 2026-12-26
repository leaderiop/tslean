---
id: T-P10-01
title: "The Lean carrier for state: a write made before a `throw` survives (D1)"
phase: P10
lane: lean
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P6-331, T-P6-332]
human_gate: null
touches:
  - "lean/TsLean/State.lean"
  - "lean/TsLean/Result.lean"
  - "lean/TsLean/Spec.lean"
  - "lean/TsLean/Tests/State.lean"
  - "spec/components/003-lean-core-library.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-020]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P10-01 — The Lean carrier for state: a write made before a `throw` survives (D1)

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
`JsResult` has a form with named state in which the state after a throw is the state at the throw.

## Why
`StateT S (Except E)` loses the writes, and every generated proof depends on the order of the layers.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.1 D1
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `lean/TsLean/Result.lean`
- `lean/TsLean/Spec.lean`

## Instructions
1. `ExceptT E (StateM S)` with the existing fault and divergence layers; `partial_fixpoint` must still work over it.
2. A pure function lifts with no cost to its theorems: one lifting lemma, used by the facade.
3. Rules for the verification conditions: read, write, `throw`, `try`, `finally`.

## Acceptance criteria
- [ ] `try { x = 1; throw e } catch { return x }` gives 1, proved
- [ ] the corpus proofs do not change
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
