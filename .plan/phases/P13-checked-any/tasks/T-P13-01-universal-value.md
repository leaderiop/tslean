---
id: T-P13-01
title: "One universal value in Lean: a case for each kind of JavaScript value, with a hidden rest for objects"
phase: P13
lane: lean
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P12-10, T-P11-18, T-P8-03, T-P6-331]
human_gate: null
touches:
  - "lean/TsLean/Value.lean"
  - "lean/TsLean/Universal.lean"
  - "lean/TsLean/Tests/Universal.lean"
  - "spec/components/003-lean-core-library.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-018]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P13-01 — One universal value in Lean: a case for each kind of JavaScript value, with a hidden rest for objects

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
`any` and `unknown` have one Lean type with tests and lemmas.

## Why
Special cases of `unknown` were filed one form at a time: 14 tasks are open.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.5 stage C
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `lean/TsLean/Value.lean`

## Instructions
1. nil, boolean, number, bigint, string, symbol, array, object with its keys, function, address.
2. The conversion from each typed value keeps what is known and no more: a typed record that becomes `any` never proves an exact key list.
3. The conversion back is a test; when it fails the run faults.
4. Extend `TsLean.Unknown`; do not add a second type.

## Acceptance criteria
- [ ] to and back gives the same value, proved for each mapped type
- [ ] a typed record that became `any` has no provable exact key list (a row of the false-theorems suite)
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
