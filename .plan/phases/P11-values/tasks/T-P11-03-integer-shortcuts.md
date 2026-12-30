---
id: T-P11-03
title: "Proved shortcuts from doubles to integers, so that integer proofs stay as easy as today"
phase: P11
lane: lean
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P11-02]
human_gate: null
touches:
  - "lean/TsLean/DoubleInt.lean"
  - "lean/TsLean/Spec.lean"
  - "lean/TsLean/Tests/DoubleInt.lean"
  - "spec/components/006-jsnum-semantics.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-019]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-03 — Proved shortcuts from doubles to integers, so that integer proofs stay as easy as today

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A proof about safe integers never sees a float.

## Why
Core has almost no lemmas about floats, and one addition takes about 6 ms in the kernel.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.8
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `lean/TsLean/Spec.lean`

## Instructions
1. For safe integers each operator equals the integer one, with its range condition. An operator that can give `-0` needs one condition more: the result is not `-0`, or the lemma is about `==` (ADR-EL-019). These are `*` (`0 * -5`), unary `-` (`-(0)`), `/` (`0 / -5`), `%` (`-4 % 2`) and the rounding functions (`Math.trunc(-1 / 2)`, `Math.floor(0 / -5)`). `+` and `-` of two integers never give `-0`.
2. The facade rewrites with these lemmas by itself.

## Acceptance criteria
- [ ] the integer proofs of the corpus close against the new lemmas in a trial file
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

### 2026-12-30T01:43Z · obj-O1 · plan amendment (PROTOCOL §6.3, coordinator's decision)
- T-P6-683 does the part of instruction 1 on `-0`: the condition "the result is not -0" on `*`, `/`, `%`, unary `-` and the rounding functions. What stays here is the step from doubles to integers.
