# PS — SMT Analyzer (Z3): counterexamples and bounded checks

> **Goal:** `@ts-lean/smt` encodes TSIR functions (pure subset, bounded) into Z3 queries to find **counterexamples** to specs and no-fail obligations in milliseconds, to report **BOUNDED(N)** results, and to generate **precondition-satisfying inputs** for DRT. Every counterexample is **replayed on the real TypeScript** before it's reported (TSL-S8). Z3 is never part of a PROVEN claim (ADR-EL-015).
>
> **Evidence:** EV-13…EV-17. On `transfer`, Z3 found the duplicate-account conservation counterexample in 4.6 ms, proved it bounded (N ≤ 10) in 12 ms once names are unique, found the Nat/JS divergence in 4.2 ms, and generated inputs in 4.5 ms. It couldn't prove the IEEE lemma (a 90 s timeout), so general proofs stay in Lean.

## Entry criteria
T-P0-11 (TSIR), T-P1-03 (JsNum spec). PS-04 needs T-P4-04 (TS runner). It runs in parallel with P3/P4.

## Exit gate
[KPI-GATES › PS exit](../../KPI-GATES.md#ps-exit-smt).

## Tasks

(Status lives in each task file and in [TRACKER](../../TRACKER.md); this table is static.)

| ID | Task | Lane | Size | Priority | Depends on |
|---|---|---|---|---|---|
| [T-PS-01](tasks/T-PS-01-smt-encoder.md) | Z3 dependency and the TSIR → SMT encoder (pure, bounded subset) | smt | L | normal | T-P0-11, T-P1-03 |
| [T-PS-02](tasks/T-PS-02-spec-annotations.md) | `//@ requires` / `//@ ensures` annotations → TSIR specs | front | M | normal | T-P0-06, T-P0-08 |
| [T-PS-03](tasks/T-PS-03-smt-planner.md) | Query planner and solver driver | smt | M | normal | T-PS-01, T-PS-02 |
| [T-PS-04](tasks/T-PS-04-smt-replay.md) | Counterexample reification and replay on real TS | smt | M | normal | T-PS-03, T-P4-04 |
| [T-PS-05](tasks/T-PS-05-smt-inputs.md) | SMT-generated DRT inputs for preconditions | smt | S | normal | T-PS-03, T-P4-03 |
| [T-PS-06](tasks/T-PS-06-lean-smt-eval.md) | Evaluate lean-smt (cvc5) for kernel-checked SMT goals | lean | M | normal | T-P1-09 |
| [T-PS-07](tasks/T-PS-07-claim-levels.md) | Claim levels in reports + the report-claims gate | evidence | M | critical-path | T-PS-04, T-P2-10, T-P4-05 |
| [T-PS-08](tasks/T-PS-08-analyze-cli.md) | `ts-lean analyze` CLI, bench and analyze report | smt | M | normal | T-PS-04, T-PS-05 |
| [T-PS-09](tasks/T-PS-09-ps09-normative.md) | Normative layer for ADR-EL-015 | evidence | S | normal | T-PS-07 |
| [T-PS-EXIT](tasks/T-PS-EXIT-ps-exit.md) | PS exit: SMT gates, ADR-EL-015 Accepted | smt | S | normal | T-PS-06, T-PS-08, T-PS-09, T-P4-07, T-P2-EXIT |
