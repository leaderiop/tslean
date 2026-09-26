# M0 — Stabilize & prepare

> **Goal:** make the ground safe before building anything new. That means: stop idiom growth, fix or honestly declare the live soundness gaps in the current tool, add the gates the new pipeline relies on (type validity, determinism, plan lint), create the workspace skeleton, and author the ADRs as *Proposed*.
>
> **Why first:** the evidence shows the current tool proves theorems about a different program in some cases (EV-04, EV-11), accepts ill-typed input (EV-05), and grows at ≈ 0.75 declarations per commit (EV-03). Building the new pipeline on an unstable base would import those problems into the baseline numbers.

## Entry criteria
- T-M0-00 (human kickoff) is done: the plan is committed on `main`, and H-1/H-2/H-8/H-9 are resolved.

## Exit gate
See [KPI-GATES › M0 exit](../../KPI-GATES.md#m0-exit-t-m0-exit). In short: typecheck gate and determinism gate live in `pnpm check`; soundness gaps fixed or declared; workspace skeleton green; ADR-EL-001…017 Proposed; plan lint green.

## Lanes
- **process:** T-M0-00 (human), 01, 02, 03, 09, 10a/b/c, 12, 13 (check-steps), 14 (CI), 16, EXIT.
- **legacy:** T-M0-04…08, 15 (the only phase allowed to touch the legacy pipeline for fixes).
- **front:** T-M0-11 (workspace skeleton; critical path into P0).

## Tasks

(Status lives in each task file and in [TRACKER](../../TRACKER.md); this table is static.)

| ID | Task | Lane | Size | Priority | Depends on |
|---|---|---|---|---|---|
| [T-M0-00](tasks/T-M0-00-human-kickoff.md) | Human kickoff: commit the plan, resolve H-1/H-2/H-8/H-9, pin qadi | process | S | critical-path | — |
| [T-M0-01](tasks/T-M0-01-baseline-and-freeze.md) | Record the baseline (SHA, CCR mark, corpus, qadi SHA) | process | S | critical-path | T-M0-00 |
| [T-M0-02](tasks/T-M0-02-pin-toolchains.md) | Pin TypeScript, Node, record the Lean pin and the TypeScript patch policy | process | S | normal | T-M0-01 |
| [T-M0-03](tasks/T-M0-03-license.md) | Add the repository LICENSE | process | S | normal | T-M0-00 |
| [T-M0-04](tasks/T-M0-04-fixture-typecheck-gate.md) | Fixture type-validity gate (ratcheting baseline) | legacy | M | normal | T-M0-02, T-M0-13 |
| [T-M0-05](tasks/T-M0-05-fix-ill-typed-fixtures.md) | Make every fixture type-valid (empty the baseline) | legacy | L | normal | T-M0-04 |
| [T-M0-06](tasks/T-M0-06-declare-number-assumption.md) | Declare the Nat number model as an explicit assumption | legacy | S | normal | T-M0-01 |
| [T-M0-07](tasks/T-M0-07-fix-utf16-sort.md) | Fix string sort order (UTF-16) in the legacy emitter | legacy | M | normal | T-M0-01, T-M0-05, T-M0-06 |
| [T-M0-08](tasks/T-M0-08-audit-object-identity.md) | Audit `===` on object-typed operands in the legacy subset | legacy | M | normal | T-M0-01, T-M0-07 |
| [T-M0-09](tasks/T-M0-09-determinism-gate.md) | Determinism double-run gate | process | M | normal | T-M0-01 |
| [T-M0-10a](tasks/T-M0-10a-adrs-batch-a.md) | Author ADR-EL-001…006 (Proposed) | process | M | normal | T-M0-01 |
| [T-M0-10b](tasks/T-M0-10b-adrs-batch-b.md) | Author ADR-EL-007…011 (Proposed) | process | M | normal | T-M0-10a |
| [T-M0-10c](tasks/T-M0-10c-adrs-batch-c.md) | Author ADR-EL-012…017 (Proposed) | process | M | normal | T-M0-10b |
| [T-M0-11](tasks/T-M0-11-workspace-skeleton.md) | pnpm workspace skeleton for the new packages | front | M | critical-path | T-M0-02, T-M0-13, T-M0-10a |
| [T-M0-12](tasks/T-M0-12-plan-lint.md) | Plan lint and tracker generator | process | M | normal | T-M0-01, T-M0-13 |
| [T-M0-13](tasks/T-M0-13-check-steps.md) | Modular check runner: auto-discovered check steps | process | M | critical-path | T-M0-01 |
| [T-M0-14](tasks/T-M0-14-ci-alignment.md) | Align CI with the plan (Node pin, then Go removal) | process | S | normal | T-M0-02 |
| [T-M0-15](tasks/T-M0-15-idiom-freeze-ratchet.md) | Idiom-freeze ratchet (evidence for ADR-EL-001) | legacy | S | normal | T-M0-13, T-M0-01 |
| [T-M0-16](tasks/T-M0-16-planned-gates.md) | Re-trigger the DoD planned gates for the new packages | process | S | normal | T-M0-13 |
| [T-M0-EXIT](tasks/T-M0-EXIT-m0-exit.md) | M0 exit: baseline KPIs, report, ADR-EL-001 Accepted | process | S | normal | T-M0-03, T-M0-05, T-M0-06, T-M0-07, T-M0-08, T-M0-09, T-M0-10c, T-M0-12, T-M0-14, T-M0-15, T-M0-16, T-M0-11 |
