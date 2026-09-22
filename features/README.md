# features — BDD acceptance suite

> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | Document ID    | EL-FEAT |
> | Revision       | 1.0 |
> | Effective Date | 2026-09-22 |
> | Status         | Effective |
> | Author         | Effect Lean Engineering |
> | Classification | Acceptance Specification |
> | Change History | 1.0 (2026-09-22): Migrated from `.reports/bdd/features/` (BDD-F01..F10) with `@REQ-EL-001..010` feature-level tags added; executor model ratified (CCR-EL-001, OP-1). |

This directory is the automation source of record for acceptance scenarios. Conventions (five-anchor binding, verdict vocabulary, `Rule:`/`Scenario Outline` rules, anti-patterns) are owned by `EL-COUNCIL-04-BDD` §3/§7 and are not restated here. The markdown mirrors in artifact 04 §4 reflect the pre-migration files; the added `@REQ-EL` tags are the recorded divergence (CCR-EL-001), and this tree wins per SPD-A4.

## Executor model (ratified OP-1, CCR-EL-001)

Two executors, one specification:

| Layer | Files | Executor | Notes |
| --- | --- | --- | --- |
| Use-case (F01–F06: `@UC-A`…`@UC-F`) | business invariants of verified pilot apps | `@effect-cucumber/gherkin` + `@effect-cucumber/vitest` with a SharedWorld (`Context.Service` + `Ref`, fresh `Layer` per scenario) | Step definitions contain no branching logic beyond world mutation and assertion (BDD-AP8 preserved) |
| Toolchain (F07–F10: `@UC-TOOL`) | extractor/IR/gate behavior | deterministic step-map runner `tools/bdd/run.sh` (artifact 04 §5.1, BDD-D5) | Exit codes are the only truth; no free-text step parsing |

Both layers are **not yet executed** — the cucumber harness lands with the first `fixtures/worlds/` builders and the workspace deps (recorded standing gap in [spec/process/definitions-of-done.md](../spec/process/definitions-of-done.md)). The `@REQ-EL` tags are already checked-by-design: `check-traceability` (DoD 5, DP-1) fails any tag absent from [spec/traceability.md §5](../spec/traceability.md).

## Files

| File | REQ-EL | Use case | Scenarios |
| --- | --- | --- | --- |
| [idempotent_payment.feature](./idempotent_payment.feature) | REQ-EL-001 | UC-A | BDD-S01…S05 |
| [transfer_invariants.feature](./transfer_invariants.feature) | REQ-EL-002 | UC-B | BDD-S06…S09 |
| [authorization.feature](./authorization.feature) | REQ-EL-003 | UC-C | BDD-S10…S13 |
| [state_machine.feature](./state_machine.feature) | REQ-EL-004 | UC-D | BDD-S14…S16 |
| [resource_lifecycle.feature](./resource_lifecycle.feature) | REQ-EL-005 | UC-E | BDD-S17…S19 |
| [data_validation.feature](./data_validation.feature) | REQ-EL-006 | UC-F (future) | BDD-S20…S22 |
| [extraction_subset.feature](./extraction_subset.feature) | REQ-EL-007 | UC-TOOL | BDD-S23…S25 |
| [determinism.feature](./determinism.feature) | REQ-EL-008 | UC-TOOL | BDD-S26…S29 |
| [diagnostics.feature](./diagnostics.feature) | REQ-EL-009 | UC-TOOL | BDD-S30…S32 |
| [ci_proof_gate.feature](./ci_proof_gate.feature) | REQ-EL-010 | UC-TOOL | BDD-S33…S36 |
