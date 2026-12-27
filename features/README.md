# features — BDD acceptance suite

> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | Document ID    | EL-FEAT |
> | Revision       | 1.9 |
> | Effective Date | 2026-09-22 |
> | Status         | Effective |
> | Author         | Effect Lean Engineering |
> | Classification | Acceptance Specification |
> | Change History | 1.9 (2026-12-27): CCR-EL-458 — T-P6-418: a runner file is named by a pattern, `<feature>.steps.test.ts` or `<feature>_<scenarios>.steps.test.ts`. The scenarios of `ts_lean_verify.feature` and `ts_lean_analyze.feature` run in several files side by side; `tests/feature-runners.test.ts` holds that each runs in exactly one. No scenario and no step changed. |
> | Change History | 1.8 (2026-12-17): CCR-EL-330 — T-P5-08 adds BDD-S66..S67 to BDD-F12 `ts_lean_extract.feature` (REQ-EL-011): the Effect library adapter of ADR-EL-016 (EL-BEH-007) through the real `ts-lean extract` — an aliased `Effect.succeed` lowers to `libCall pkg:effect/Effect#succeed` while a program function `succeed` of a program module named `Effect` stays a program `call` (S66); `Effect.die` is refused with a located TSL-E401 and a `throw` inside an `Effect.gen` body with a located TSL-E404, each on its own declaration, beside an admitted gen block that extracts, with no Effect external in the written module (S67). |
> | Change History | 1.7 (2026-12-01): CCR-EL-269 — T-P4-09 adds BDD-F15 `ts_lean_drt.feature` (REQ-EL-014, BDD-S62..S65): the differential random testing gate of ADR-EL-014 through the real `ts-lean drt` on the corpus declaration `ruleCount`, against the corpus `tsl-oracle` and against an oracle in front of it that changes that declaration's answers — agreement passes and the report is byte-identical when re-run (S62); a result one too large is a confirmed, shrunk divergence its replay command reproduces (S63); a model failure is outside the model, never a pass, and fails the gate pinned to the agreeing report (S64); a line that is not a protocol answer is a harness failure (S65). Runner `ts_lean_drt.steps.test.ts`, steps `step-definitions/DrtSteps.ts`. |
> | Change History | 1.6 (2026-12-01): CCR-EL-267 — T-P2-17 adds BDD-S57..S61 to BDD-F13 `ts_lean_verify.feature` (REQ-EL-012): the loop lowering of ADR-EL-010 and the file and axiom boundaries of ADR-EL-013 through the real `ts-lean verify` — a `for…of` with an early `return` generated as a Lean `for` and a theorem about it PROVEN by `rfl`, a `while` that never ends generated as a `TsLean.Loop.run` and its divergence PROVEN from an invariant, a `return` out of `finally` refused `TSL-E504` while the loops beside it are built, a hand-written file on the generated tree kept byte for byte while `translate` fails and the rest is skipped, and a proof resting on a declared axiom UNPROVEN with the audit failing.<br>1.5 (2026-12-01): CCR-EL-263 — T-P3-09 adds BDD-S52..S56 to BDD-F12 `ts_lean_extract.feature` (REQ-EL-011): the Tier-1 ownership refusals of ADR-EL-012 through the real CLI — an interior assignment to a record another local holds `TSL-E314`, a callback incrementing a captured counter `TSL-E302`, record `===` `TSL-E303` and record `includes` `TSL-E304`, `Object.keys` of a record parameter `TSL-E305`, `Reflect.get` `TSL-E310` with the six realm assumptions stated verbatim in the written TSIR — each beside a declaration the rule admits, which extracts.<br>1.4 (2026-12-01): CCR-EL-257 — T-PS-24 adds BDD-F14 `ts_lean_analyze.feature` (REQ-EL-013, BDD-S46..S51: the claim levels of `ts-lean analyze` — a replay-confirmed counterexample REFUTED with its witness, an unreproduced havoc counterexample `unconfirmed` with its reason, an all-`unsat` function BOUNDED at the depth, a solver timeout and a model escape `unknown` — and `ts-lean report` failing an analyze document whose summary claims a level its replay records do not support), executed against the real CLI on `fixtures/analyze-claims/`.<br>1.3 (2026-09-30): CCR-EL-172 — T-P2-12 adds BDD-F13 `ts_lean_verify.feature` (REQ-EL-012, BDD-S41..S45: the `ts-lean verify --project` contract — a kernel-checked theorem PROVEN about its TS declaration, a broken proof located at the TS line, a `sorry` UNPROVEN and failing the audit, an ill-typed project refused with a located TSL-E001, nothing claimed without a proof library), executed against the real CLI and Lake; the execution-state table now also lists BDD-F12 (`ts_lean_extract.feature`, REQ-EL-011, T-P0-16).<br>1.2 (2026-09-24): CCR-EL-050 — divergence #2 CLOSED: S03-S05, S07, S09 drop `@skip` and execute against the real `effect-lean check` proof gate (authorization.feature's S10-S13 were already executing this way; this brings idempotent_payment/transfer_invariants to the same state). Suite: 72/72 green, 0 skipped.<br>1.1 (2026-09-22): Suite executes in the merge gate (DoD 5) — S01, S02, S06, S08 green against the reference fixture apps; S03–S05, S07, S09 deferred via `@skip` (divergence #2, CCR-EL-002); cucumber-grammar conventions recorded.<br>1.0 (2026-09-22): Migrated from `.reports/bdd/features/` (BDD-F01..F10) with `@REQ-EL-001..010` feature-level tags added; executor model ratified (CCR-EL-001, OP-1). |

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
