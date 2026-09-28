---
id: T-PS-05
title: "SMT-generated DRT inputs for preconditions"
phase: PS
lane: smt
status: review
owner: omp-lean-p1-06
claimed_at: 2026-09-28T03:55Z
size: S
priority: normal
depends_on: [T-PS-03, T-P4-03]
human_gate: null
touches:
  - "packages/smt/src/inputs.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/smt/test/inputs.test.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-015, ADR-EL-014]
evidence: [EV-16]
---

# T-PS-05 — SMT-generated DRT inputs for preconditions

> **Status:** `todo` · **Size:** S · **Lane:** smt · **Priority:** normal
> **Depends on:** [T-PS-03](T-PS-03-smt-planner.md), [T-P4-03](../../P4-drt/tasks/T-P4-03-arbitraries.md)
> **Unblocks:** [T-PS-08](T-PS-08-analyze-cli.md)

## Goal

For functions whose random inputs mostly hit out-of-model results or violate `requires`, the DRT runner can ask the SMT analyzer for K distinct precondition-satisfying inputs (blocking-clause enumeration, as in EV-16) and mix them into the random stream.

## Why

Random generators are weak on tight preconditions (review T10a). EV-16 generated 5 valid inputs in 4.5 ms.

## Read first

- EV-16 in the evidence log

## Deliverables

- `inputs.ts` + DRT integration flag `--smt-inputs` + tests

## Instructions

1. Cap per-function enumeration (default 50) and time (2 s).

## Acceptance criteria

- [ ] on the `transfer` corpus function, the out-of-model ratio drops (report before/after)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Keep the SMT-derived inputs deterministic for a given seed.

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T05:20Z · omp-lean-p1-06 · in-progress -> review
- Did: `packages/smt/src/inputs.ts` (new) — the blocking-clause input enumerator: the
  caller declares the input scalars as flat Int mirror channels (with inclusive ranges),
  any cross-channel precondition asserts, and a `reify` callback; the enumerator solves,
  reads the assignment from the model text, reifies, blocks the exact assignment with a
  negated conjunction, and repeats until K inputs, unsat, or a cap. Flat channels keep the
  model readback a single robust scan of `(define-fun <name> () Int ...)` (Z3 puts the body
  on its own line and renders negatives as `(- 5)`) — no Seq/datatype term parsing — and
  make the blocking clauses exact-Int, so the enumeration is deterministic: Z3 is
  deterministic on a fixed script sequence and the time budget is checked before each
  solve, never mid-solve (the pitfall). Caps per the Instructions: 50 inputs / 2 s, both
  defaults overridable. `packages/drt/src/arbitrary.ts`: `withSmtInputs(random, smtInputs,
  weight)` — the `--smt-inputs` integration; the SMT share is an `fc.nat` index pick (a
  pure, seed-replayable arbitrary — a stateful cursor inside a map would break
  fast-check's determinism), the rest flows from the random generator. The CLI flag
  surface itself lands with T-PS-08 (outside these touches); this is the integration
  point it binds.
- Acceptance: on the `transfer` corpus function (EV-16 precondition: amount > 1000, the
  source account exists and covers the amount, target exists, names distinct) the
  out-of-model ratio DROPS — before 0.990 / after 0.510 over 200 samples (weight 50, seed
  1234), byte-identical replay of the mixed stream under the same seed (evidence run via
  the real `withSmtInputs` + `enumerateInputs` surfaces through a throwaway script, since
  removed; the permanent regression in `inputs.test.ts` mirrors the weighted pick inline to
  stay inside this task's touches). `pnpm vitest run packages/smt/test/inputs.test.ts` →
  5 passed (5): 5 distinct valid inputs; byte-identical double run; unsat box → [] and
  terminates; count cap honored; ratio drop ≥ 30 pp. `pnpm check` exit 0; tsc clean; diff
  confined to inputs.ts + arbitrary.ts + inputs.test.ts + the task file.
- Evidence: branch `tsl/T-PS-05-drt-inputs` @ the review flip; commit "blocking-clause
  input enumerator..." + the in-progress and review flips.
- Deviations: the precondition is expressed as SMT constraints over the flat channels
  rather than through `TsirFunction.specs` — the front-end does not attach specs yet
  (module lowering hardcodes `specs: null`), so there is nothing to consume; when spec
  attachment lands, the channels can be derived from the encoded requires. P104's reifier
  (reify.ts) was deliberately not coupled: the flat-channel readback needs none of it, and
  the enumerator stays valid if the symbol mangling changes.
- Open: none.
- Next: T-PS-08 binds `--smt-inputs` in the analyze CLI to `enumerateInputs` +
  `withSmtInputs`.
