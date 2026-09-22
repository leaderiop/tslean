# Traceability

> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | Document ID    | EL-RTM |
> | Revision       | 1.0 |
> | Effective Date | 2026-09-22 |
> | Status         | Effective |
> | Author         | Effect Lean Engineering |
> | Classification | Traceability Matrix |
> | Change History | 1.0 (2026-09-22): Initial scaffold — REQ-EL-001..010 seeded with the migrated feature files (CCR-EL-001); URS/BEH/INV/ADR/KPI/Evidence columns populate as those artifacts land. |

---

The chain: requirement → spec statement → design decision → acceptance scenario → KPI → evidence, with audit closure back to the requirement. Full scheme and enforcement rules: [`.harness/10-cross-cutting/traceability.md`](../.harness/10-cross-cutting/traceability.md); the asymmetry rule (forward completeness **and** backward validity, build fails on asymmetry) is EL-COUNCIL-06 §10.

## §1 Behavior to source

Empty — no behaviors yet (DP-1). Format: | Behavior file | Range | Source module |

## §2 Invariant traceability

Empty. Format: | Invariant | Description | Enforced by | Test |

## §3 Decision traceability

Empty. Format: | Decision | Title | Affected invariants |

## §4 Test file map

Empty. Format: | Test file | Covers |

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

Scenario-level identity remains `BDD-Snn` per BDD-T1 (EL-COUNCIL-04-BDD §3); the 36-row scenario skeleton lives in artifact 04 §6 and migrates into §6 here as obligations land.

## §6 Coverage targets

Empty — targets are set per package as packages exist (trigger: first `src/` package, DP-1). Format: | Scope | Statements | Branches | Enforced by |
