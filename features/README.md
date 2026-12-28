# features — BDD acceptance suite

> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | Document ID    | EL-FEAT |
> | History | [the changes of the specification](../spec/CHANGES.md), and the rows before them |
> | Status         | Effective |
> | Author         | Effect Lean Engineering |
> | Classification | Acceptance Specification |

This directory is the automation source of record for acceptance scenarios. Conventions (five-anchor binding, verdict vocabulary, `Rule:`/`Scenario Outline` rules, anti-patterns) are owned by `EL-COUNCIL-04-BDD` §3/§7 and are not restated here. The markdown mirrors in artifact 04 §4 reflect the pre-migration files; the added `@REQ-EL` tags are a recorded divergence (CCR-EL-001); the `@skip` divergence (CCR-EL-002) is closed (CCR-EL-050) — this tree wins per SPD-A4.

## Executor model (ratified OP-1, CCR-EL-001)

Two executors, one specification:

| Layer | Files | Executor | Notes |
| --- | --- | --- | --- |
| Use-case (F01–F06: `@UC-A`…`@UC-F`) | business invariants of verified pilot apps | `@effect-cucumber/gherkin` + `@effect-cucumber/vitest` with a SharedWorld (`Context.Service` + `Ref`, fresh `Layer` per scenario) | Step definitions contain no branching logic beyond world mutation and assertion (BDD-AP8 preserved) |
| Toolchain (F07–F10: `@UC-TOOL`) | extractor/IR/gate behavior | deterministic step-map runner `tools/bdd/run.sh` (artifact 04 §5.1, BDD-D5) | Exit codes are the only truth; no free-text step parsing |

The toolchain layer's runner lands with the extractor (DP-1); the use-case layer executes now (DoD 5), including its `@oracle:proof` scenarios (CCR-EL-050).

## Cucumber-grammar conventions (locked by the running suite, CCR-EL-002)

- Bare integers in step text → `{int}` (typed `number`; negative amounts included).
- Quoted tokens (`"P-100"`) → `{string}`.
- Unquoted single words (`InvalidAmount`) → `{word}`.
- Unquoted multi-word substitution rows (S02's events) match no hole — register literal patterns; the rows are fixed by the feature file.
- `Effect.fn` results are called: `yield* readState()`, never `yield* readState`.

## Execution state

| File | REQ-EL | Executed (DP-0) | Deferred (`@skip`, awaiting extractor) |
| --- | --- | --- | --- |
| [idempotent_payment.feature](./idempotent_payment.feature) | REQ-EL-001 | S01, S02, S03, S04, S05 | — |
| [transfer_invariants.feature](./transfer_invariants.feature) | REQ-EL-002 | S06, S07, S08, S09 | — |
| [authorization.feature](./authorization.feature) | REQ-EL-003 | S10, S11, S12, S13 | — |
| [state_machine.feature](./state_machine.feature) | REQ-EL-004 | — | whole file (not yet registered) |
| [resource_lifecycle.feature](./resource_lifecycle.feature) | REQ-EL-005 | — | whole file (not yet registered) |
| [data_validation.feature](./data_validation.feature) | REQ-EL-006 | — | whole file (`@phase:future`) |
| [extraction_subset.feature](./extraction_subset.feature) | REQ-EL-007 | — | whole file (toolchain layer) |
| [determinism.feature](./determinism.feature) | REQ-EL-008 | — | whole file (toolchain layer) |
| [diagnostics.feature](./diagnostics.feature) | REQ-EL-009 | — | whole file (toolchain layer) |
| [ci_proof_gate.feature](./ci_proof_gate.feature) | REQ-EL-010 | — | whole file (toolchain layer) |
| [ts_lean_extract.feature](./ts_lean_extract.feature) | REQ-EL-011 | S37, S38, S39, S40, S52, S53, S54, S55, S56, S66, S67 | — |
| [ts_lean_verify.feature](./ts_lean_verify.feature) | REQ-EL-012 | S41, S42, S43, S44, S45, S57, S58, S59, S60, S61 | — |
| [ts_lean_analyze.feature](./ts_lean_analyze.feature) | REQ-EL-013 | S46, S47, S48, S49, S50, S51 | — |
| [ts_lean_drt.feature](./ts_lean_drt.feature) | REQ-EL-014 | S62, S63, S64, S65 | — |

Runner files exist only where scenarios execute. They are named `<feature>.steps.test.ts`, and `<feature>_<scenarios>.steps.test.ts` where the scenarios of a feature are spread over files that run side by side; each scenario runs in exactly one of them (`tests/feature-runners.test.ts`). A whole-file-deferred feature gets its runner when its reference app and world exist — never a runner of failing stubs.
