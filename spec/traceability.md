# Traceability

> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | Document ID    | EL-RTM |
> | Revision       | 1.1 |
> | Effective Date | 2026-09-22 |
> | Status         | Effective |
> | Author         | Effect Lean Engineering |
> | Classification | Traceability Matrix |
> | Change History | 1.1 (2026-09-27): §1–§4 populate for the TsLean foundation behaviors: EL-BEH-001's four behaviors map to their `lean/TsLean` source modules, INV-EL-001..005 to their enforcing gates and tests, ADR-EL-007/008/009/011 to their affected invariants, and the TsLean test files to their coverage (CCR-EL-108). |
> | Change History | 1.0 (2026-09-22): Initial scaffold — REQ-EL-001..010 seeded with the migrated feature files (CCR-EL-001); URS/BEH/INV/ADR/KPI/Evidence columns populate as those artifacts land. |

---

The chain: requirement → spec statement → design decision → acceptance scenario → KPI → evidence, with audit closure back to the requirement. Full scheme and enforcement rules: [`.harness/10-cross-cutting/traceability.md`](../.harness/10-cross-cutting/traceability.md); the asymmetry rule (forward completeness **and** backward validity, build fails on asymmetry) is EL-COUNCIL-06 §10.

## §1 Behavior to source

| Behavior file | Range | Source module |
| --- | --- | --- |
| `spec/behaviors/001-tslean-foundation.md` | BEH-EL-001 | `lean/TsLean/Result.lean`; `partial_fixpoint` bodies across `lean/TsLean` |
| `spec/behaviors/001-tslean-foundation.md` | BEH-EL-002 | `lean/TsLean/Num.lean` |
| `spec/behaviors/001-tslean-foundation.md` | BEH-EL-003 | `lean/TsLean/String.lean` |
| `spec/behaviors/001-tslean-foundation.md` | BEH-EL-004 | `lean/TsLean/Spec.lean`, `lean/TsLean/Examples/` |

## §2 Invariant traceability

| Invariant | Description | Enforced by | Test |
| --- | --- | --- | --- |
| INV-EL-001 | Grid rows agree with Node | `pnpm check` steps 49 + 51 | `lean/TsLean/Tests/GridNum.lean`, `GridString.lean` |
| INV-EL-002 | Array/collections grid rows agree with Node | `pnpm check` steps 49 + 51 | `lean/TsLean/Tests/GridArray.lean`, `GridCollections.lean` |
| INV-EL-003 | Axiom hygiene of the Lean libraries | `pnpm check` step 51 | `scripts/check-lean-axioms.mjs TsLean` |
| INV-EL-004 | Fault channels are distinguishable | `pnpm check` step 51 | `lean/TsLean/Tests/Result.lean` |
| INV-EL-005 | Monadic combinators are monotone-registered | `pnpm check` steps 51 + 52 | `lean/TsLean/Tests/Array.lean`, `lean/TsLean/Examples/` |

## §3 Decision traceability

| Decision | Title | Affected invariants |
| --- | --- | --- |
| ADR-EL-007 | Translated code lives in the `JsResult` carrier; recursion uses `partial_fixpoint` | INV-EL-004, INV-EL-005 |
| ADR-EL-008 | `JsNum`: checked safe-integer arithmetic with explicit model failures | INV-EL-001 |
| ADR-EL-009 | `JsString`: UTF-16 code units with first-class lone surrogates | INV-EL-001, INV-EL-002 |
| ADR-EL-011 | `TsLean.Spec` is the one stable proof surface | INV-EL-003, INV-EL-005 |

## §4 Test file map

| Test file | Covers |
| --- | --- |
| `lean/TsLean/Tests/Result.lean` | BEH-EL-001 (INV-EL-004) |
| `lean/TsLean/Tests/GridNum.lean` | BEH-EL-002 (INV-EL-001) |
| `lean/TsLean/Tests/GridNumBoundary.lean` | BEH-EL-002 (INV-EL-001) |
| `lean/TsLean/Tests/GridString.lean` | BEH-EL-003 (INV-EL-001) |
| `lean/TsLean/Tests/GridArray.lean` | BEH-EL-002/003 numeric-element semantics (INV-EL-002) |
| `lean/TsLean/Tests/GridCollections.lean` | Map/Set/Math/Object semantics (INV-EL-002) |
| `lean/TsLean/Tests/Array.lean` | BEH-EL-001 (INV-EL-005) |
| `lean/TsLean/Examples/` | BEH-EL-004 (INV-EL-003) |

## §5 Acceptance scenario traceability

Seeded with the migrated feature files (CCR-EL-001). The Behavior column is intentionally empty — behaviors do not exist yet; populating it is DP-1 work, and `check-traceability` (DoD 5) will fail any `@REQ-EL` tag absent from this table.

| Tag | Feature file | Behavior |
| --- | ------------ | -------- |
| REQ-EL-001 | `features/idempotent_payment.feature` (UC-A) | — |
| REQ-EL-002 | `features/transfer_invariants.feature` (UC-B) | — |
| REQ-EL-003 | `features/authorization.feature` (UC-C) | — |
| REQ-EL-004 | `features/state_machine.feature` (UC-D) | — |
| REQ-EL-005 | `features/resource_lifecycle.feature` (UC-E) | — |
| REQ-EL-006 | `features/data_validation.feature` (UC-F) | — |
| REQ-EL-007 | `features/extraction_subset.feature` (UC-TOOL) | — |
| REQ-EL-008 | `features/determinism.feature` (UC-TOOL) | — |
| REQ-EL-009 | `features/diagnostics.feature` (UC-TOOL) | — |
| REQ-EL-010 | `features/ci_proof_gate.feature` (UC-TOOL) | — |
| REQ-EL-011 | `features/ts_lean_extract.feature` (UC-TOOL) | — |

Scenario-level identity remains `BDD-Snn` per BDD-T1 (EL-COUNCIL-04-BDD §3); the 36-row scenario skeleton lives in artifact 04 §6 and migrates into §6 here as obligations land.

## §6 Coverage targets

Empty — targets are set per package as packages exist (trigger: first `src/` package, DP-1). Format: | Scope | Statements | Branches | Enforced by |
