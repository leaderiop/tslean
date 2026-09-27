---
id: T-P1-10
title: "Reasoning about `partial_fixpoint` loops (termination and correctness)"
phase: P1
lane: lean
status: claimed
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

- [ ] `lake build` of the example exits 0 with no `sorry`
- [ ] `#print axioms` on the example theorem shows only standard axioms
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- If the auto-generated induction principles can't express the needed admissibility, stop and write up the gap with evidence (this is the riskiest Lean task, R-1/R-6).

## Out of scope

- Automation beyond the pattern

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
