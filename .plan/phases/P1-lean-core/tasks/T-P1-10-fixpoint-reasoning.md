---
id: T-P1-10
title: "Reasoning about `partial_fixpoint` loops (termination and correctness)"
phase: P1
lane: lean
status: review
owner: omp-lean-p1-06
claimed_at: 2026-09-27T08:05:31Z
size: L
priority: normal
depends_on: [T-P1-09]
human_gate: null
touches:
  - "lean/TsLean/Fixpoint.lean"
  - "lean/TsLean/Examples/While.lean"
  - "lean/TsLean/Spec.lean"
  - "lean/TsLean/Examples.lean"
  - "lean/TsLean.lean"
kpis: [TSL-E1]
adrs: [ADR-EL-007, ADR-EL-010]
evidence: []
---

# T-P1-10 — Reasoning about `partial_fixpoint` loops (termination and correctness)

> **Status:** `todo` · **Size:** L · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-P1-09](T-P1-09-spec-facade.md)
> **Unblocks:** [T-P1-EXIT](T-P1-EXIT-p1-exit.md), [T-P2-11a](../../P2-translator/tasks/T-P2-11a-proof-port-a.md), [T-P2-11b](../../P2-translator/tasks/T-P2-11b-proof-port-b.md), [T-P2-11c](../../P2-translator/tasks/T-P2-11c-proof-port-c.md), [T-P2-11d](../../P2-translator/tasks/T-P2-11d-proof-port-d.md), [T-P2-11e](../../P2-translator/tasks/T-P2-11e-proof-port-e.md), [T-P2-11f](../../P2-translator/tasks/T-P2-11f-proof-port-f.md), [T-P2-11g](../../P2-translator/tasks/T-P2-11g-proof-port-g.md), [T-P2-11h](../../P2-translator/tasks/T-P2-11h-proof-port-h.md), [T-P2-11i](../../P2-translator/tasks/T-P2-11i-proof-port-i.md), [T-P2-11j](../../P2-translator/tasks/T-P2-11j-proof-port-j.md), [T-P2-11k](../../P2-translator/tasks/T-P2-11k-proof-port-k.md), [T-P2-11l](../../P2-translator/tasks/T-P2-11l-proof-port-l.md), [T-P2-11m](../../P2-translator/tasks/T-P2-11m-proof-port-m.md)

## Goal

There's a documented, reusable pattern (lemmas plus an example) for proving that a `partial_fixpoint`-defined while-loop in `JsResult` terminates (`run ≠ none`) and satisfies a postcondition, using fixpoint induction and a measure.

## Why

General loops and recursion are translated with `partial_fixpoint` (ADR-EL-010). Without a proof pattern, users can't prove anything about them. Aeneas needed admissibility proofs for exactly this (reference: `Aeneas/Std/WP.lean`, ≈ lines 52–93).

## Read first

- Lean reference: recursive definitions / `partial_fixpoint` (https://lean-lang.org/doc/reference/latest/Definitions/Recursive-Definitions/)
- Aeneas `backends/lean/Aeneas/Std/WP.lean` (design reference)
- [Lean carrier notes](../../../reference/LEAN-carrier-notes.md)

## Deliverables

- `Fixpoint.lean` (admissibility of the predicates you need, a `terminates_of_measure` style lemma)
- `Examples/While.lean`: `while (i < n) { acc += i; i++ }` translated by hand the way the translator will, proved to terminate for `n` safe and to compute the triangular sum

## Instructions

1. Check what Lean generates for `partial_fixpoint` definitions (`.fixpoint_induct` / `.partial_correctness` principles) in 4.34.0 before writing custom lemmas.
2. Expose the result through the facade (`tsl_terminates` or documented lemma names).

## Acceptance criteria

- [x] `lake build` of the example exits 0 with no `sorry`
- [x] `#print axioms` on the example theorem shows only standard axioms
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- If the auto-generated induction principles can't express the needed admissibility, stop and write up the gap with evidence (this is the riskiest Lean task, R-1/R-6).

## Out of scope

- Automation beyond the pattern

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T07:19Z · omp-lean-p1-06 · in-progress -> review
- Did: `lean/TsLean/Fixpoint.lean` (new, 186 lines): the reusable reasoning pattern for
  `partial_fixpoint` while-loops over `JsResult` — `whileLoop` (the translator's lowering shape,
  ADR-EL-010), `whileSpec` (step-indexed total unfolding), `whileLoop_eq_whileSpec` (the loop
  equals its unfolding at measure `μ s`), `whileLoop_run_eq_whileSpec`, `whileSpec_pure`,
  `whileLoop_run_ne_none` (`terminates_of_measure` style), `whileLoop_eq_pure` (termination +
  value). The helper draft's `fixpoint_induct` route was unusable for termination (the
  constant-`none` chain violates the `P ⊥` admissibility clause on the flat `JsResult` order);
  helper draft repaired by omp-lean-p1-06 to the measure-induction route, with the finding
  documented in the module docstring (the T-P1-10 pitfalls write-up). `lean/TsLean/Examples/While.lean`
  (new, 122 lines): hand-translation of `while (i < n) { acc += i; i++ }` exactly as the
  translator lowers it, proved to never diverge (`triLoop_terminates`, all initial states) and to
  compute the exact triangular sum (`triLoop_computes`, counter ends at `n`, accumulator gains
  `triSum s.1 (n - s.1)`), with the unfolding invariant `whileSpec_tri` and a closed-form sanity
  example (`triSum 0 5 = 10`). Wiring: `import TsLean.Fixpoint` appended to `lean/TsLean.lean`
  (library root, so the module joins the `TsLean` axiom audit) and `import TsLean.Examples.While`
  appended to `lean/TsLean/Examples.lean` — both append-only import blocks. Touches extended with
  `lean/TsLean.lean` (PROTOCOL §6.3). `Spec.lean` (in touches) deliberately unmodified: the
  facade exposure is via the documented lemma names (`whileLoop_eq_whileSpec`,
  `whileLoop_run_ne_none`, `whileLoop_eq_pure`) per instruction 2's alternative, keeping the
  `TsLean.Spec` WP surface stable for the P2 proof ports.
- Acceptance:
  - "lake build of the example exits 0 with no sorry": `lake build TsLean.Examples` → "Build
    completed successfully (11 jobs)" (then 19 jobs after the root wiring); no `sorry`:
    `node scripts/check-lean-axioms.mjs TsLean.Examples` → "TsLean.Examples: 5 source files,
    78 declarations, clean", exit 0.
  - "#print axioms on the example theorem shows only standard axioms": explicit
    `#print axioms TsLean.Examples.While.triLoop_terminates` → `[propext, Classical.choice,
    Quot.sound]`; `...triLoop_computes` → `[propext, Classical.choice, Quot.sound]`;
    `...whileSpec_tri` → `[propext, Quot.sound]`. Whole-library audit:
    `node scripts/check-lean-axioms.mjs TsLean` → "TsLean: 24 source files, 661 declarations,
    clean", exit 0.
  - "pnpm check exits 0 on the branch": `pnpm check` → exit 0 (all steps green incl. step 49
    grids, step 50/51 Lean builds, step 52 examples+axiom audit, step 60 package typecheck).
    PROTOCOL §7: `node scripts/check-plan.mjs` → exit 0 (147 tasks, 1 warning: T-M0-05/T-P1-11
    spec overlap, unrelated to this branch); no `spec/` changes → no CCR row required;
    `git diff --stat main...HEAD` → 5 files, all in `touches` (task file, `lean/TsLean.lean`,
    `lean/TsLean/Examples.lean`, `lean/TsLean/Examples/While.lean`, `lean/TsLean/Fixpoint.lean`);
    deterministic outputs: n/a — no generator in this task, all sources hand-written;
    regression gate: the example theorems fail to compile (and step 52 fails) if the pattern
    or the facade regresses.
- Evidence: branch `tsl/T-P1-10-fixpoint-reasoning`, commits `80e124c` (measure-induction
  reasoning + §6.3 note in message), `841d553` (While example, library-root wiring, touches
  extension), plus the final review-flip commit.
- Deviations: instruction 1's investigation conclusion (the generated `fixpoint_induct`
  principle cannot express the termination claim; `partial_correctness`-style reasoning goes
  through the unfolding equation + measure induction instead) is recorded in
  `Fixpoint.lean`'s module docstring rather than a separate memo — it is the pattern's user
  contract. `Examples/While.lean` does not use the `tsl_vcgen` facade: it demonstrates the
  lower-level `partial_fixpoint` reasoning pattern that the WP facade itself rests on;
  check-step 52's facade rule (no raw `mvcgen`) is respected.
- Open: none.
- Next: reviewer re-runs every acceptance command from a clean checkout of the branch. The P2
  proof ports (T-P2-11*) should consume `whileLoop_eq_whileSpec` / `whileLoop_run_ne_none` /
  `whileLoop_eq_pure` by name; if a `tsl_terminates` facade alias is wanted later it can be a
  one-line `alias` in `Spec.lean`.
