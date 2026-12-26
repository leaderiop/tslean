---
id: T-P9-21
title: "No Lean build of a large project was ever measured"
phase: P9
lane: evidence
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-332]
human_gate: null
touches:
  - "scripts/bench-lean-scale.mjs"
  - ".reports/tsl/bench/lean-scale.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P9-21 — No Lean build of a large project was ever measured

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
We know the build time and memory of 10,000, 30,000 and 100,000 generated lines.

## Why
The largest measured project is tempo with 5,992 lines of Lean. It is the main unknown for scale, and P12 multiplies recursion.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.5 row 17
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered


## Instructions
1. Generate the project from copies of real modules with renamed declarations; say in the report that it is synthetic.
2. Measure cold and incremental builds, one module changed, and peak memory. Use the heavy-run queue.
3. File a task for each cause that grows faster than the lines.

## Acceptance criteria
- [ ] a table with the three sizes and the slowest declarations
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
