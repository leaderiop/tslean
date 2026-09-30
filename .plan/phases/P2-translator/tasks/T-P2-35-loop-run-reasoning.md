---
id: T-P2-35
title: "Reasoning principles for `TsLean.Loop.run`: measure termination, value, and a port of the while-loop example to the emitted shape"
phase: P2
lane: lean
status: in-progress
owner: omp-lean-235
claimed_at: 2026-09-30T00:00:00Z
size: M
priority: normal
depends_on: [T-P2-32]
human_gate: null
touches:
  - "lean/TsLean/Loop.lean"
  - "lean/TsLean/Tests/Loop.lean"
  - "lean/TsLean/Examples/**"
  - "lean/TsLean/Examples.lean"
  - "scripts/gen-loop-examples.mjs"
  - "scripts/check-steps/53-loop-examples.mjs"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
  - ".plan/phases/P2-translator/tasks/T-P2-41-*.md"
  - ".plan/phases/P2-translator/tasks/T-P2-42-*.md"
kpis: [TSL-C1]
adrs: [ADR-EL-007, ADR-EL-010]
evidence: []
ccr: CCR-EL-167
---

# T-P2-35 — Proving things about emitted loops

> **Filed by:** T-P2-32 (omp-translate-32), 2026-09-29.

## Goal

A proof about a translated loop (`sumBelow`, the T-P2-32 fixture) closes with the facade: `run_eq_runSpec` (measure-indexed unfolding, the T-P1-10 `whileLoop_eq_whileSpec` pattern) for `TsLean.Loop.run`, termination (`run ≠ none` under a decreasing measure) and total correctness, plus the bridge from the emitted `do`-form body to a state function.

## Why

T-P2-32 lowers every `while`/`for (;;)`/`do … while` to `TsLean.Loop.run` (ADR-EL-010 as amended) and proves only monotonicity (`monotone_run`) and divergence (`run_eq_none_of_invariant`). `TsLean.Fixpoint.whileLoop` (T-P1-10) has the termination/value pattern but a pure guard and no outcome; emitted loops have a fallible test and `Ctl` outcomes. Termination proofs are out of scope of T-P2-32.

## Deliverables

- `Loop.lean`: `runSpec` (step-indexed), `run_eq_runSpec`, `run_run_ne_none`, `run_eq_pure` with the same hypotheses shape as `Fixpoint.lean`.
- `Examples/`: `sumBelow 4 = 6` and `∀ n ≤ bound, sumBelow n` terminates, proved on the EMITTED text (`packages/translate/test/fixtures/loops/input.ts`).

## Acceptance criteria

- [ ] `lake build TsLean TsLean.Examples` exits 0; `node scripts/check-lean-axioms.mjs TsLean` clean
- [ ] `pnpm check` exits 0
