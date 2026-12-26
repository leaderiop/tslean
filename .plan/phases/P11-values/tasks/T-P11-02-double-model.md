---
id: T-P11-02
title: "A Lean model of JavaScript numbers on `Float`: operators, comparison, rounding, `%`"
phase: P11
lane: lean
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P6-332, T-P6-331]
human_gate: null
touches:
  - "lean/TsLean/Double.lean"
  - "lean/TsLean/Tests/Double.lean"
  - "scripts/gen-lean-grids.mjs"
  - "spec/components/006-jsnum-semantics.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-019]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-02 — A Lean model of JavaScript numbers on `Float`: operators, comparison, rounding, `%`

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Every operator on `number` has a definition on doubles that equals Node bit by bit.

## Why
Since Lean 4.33 `Float` is logical: `0.1 + 0.2 ≠ 0.3` is proved by `decide`. Every fraction is one value today.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.8
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered


## Instructions
1. `==` of `Float` is `===`; Lean's equality is `Object.is`.
2. `floor`, `ceil` and `round` are opaque in core, and it has no `trunc` or `%`: define them on the model. `sqrt` is defined in core on Lean 4.34.0 and computes in the kernel (checked by T-P6-331).
3. Compare with Node on edge values: NaN, -0, infinities, 2^53, subnormals, ties. The four soundness errors of Dafny's doubles were all at such edges.
4. Take ideas from lean-hardware-float after a licence check. No Mathlib (D-31).
5. `Object.is` is Lean's equality; the constants `Number.MAX_VALUE`, `MIN_VALUE`, `EPSILON` and the safe limits.

## Acceptance criteria
- [ ] the grids equal Node on at least 10,000 pairs per operator
- [ ] only the standard axioms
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
