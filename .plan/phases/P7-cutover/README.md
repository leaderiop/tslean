# P7 — Cutover, legacy deletion, rename

> **Goal:** the new pipeline becomes the only one. DoD gates call `ts-lean`, the legacy pipeline and its artifacts are deleted, legacy spec documents are withdrawn with CCRs, and (after H-3) the product is renamed ts-lean with an amended PRD scope.

## Entry criteria
P5 exit done; P4 green at nightly scale for 7 consecutive days; the [ARCHITECTURE cutover checklist](../../ARCHITECTURE.md#cutover-checklist-t-p7-01) is complete.

## Exit gate
[KPI-GATES › P7 exit](../../KPI-GATES.md#p7-exit-cutover).

## Tasks

(Status lives in each task file and in [TRACKER](../../TRACKER.md); this table is static.)

| ID | Task | Lane | Size | Priority | Depends on |
|---|---|---|---|---|---|
| [T-P7-01](tasks/T-P7-01-cutover-readiness.md) | Cutover readiness review | process | S | critical-path | T-M0-EXIT, T-P0-EXIT, T-P1-EXIT, T-P2-EXIT, T-P3-EXIT, T-P4-EXIT, T-PS-EXIT, T-P5-EXIT, T-P6-EXIT, T-P4-08 |
| [T-P7-02](tasks/T-P7-02-repoint-gates.md) | Re-point DoD gates to `ts-lean`; retire legacy gates | process | M | critical-path | T-P7-01 |
| [T-P7-03](tasks/T-P7-03-delete-legacy.md) | Delete the legacy pipeline and withdraw legacy specs | legacy | M | critical-path | T-P7-02 |
| [T-P7-04](tasks/T-P7-04-rename.md) | Rename to ts-lean and amend the PRD scope (H-3) | process | L | critical-path | T-P7-03 |
| [T-P7-05](tasks/T-P7-05-docs.md) | Documentation set for ts-lean | process | M | critical-path | T-P7-03, T-P7-04 |
| [T-P7-06](tasks/T-P7-06-p706-normative.md) | Normative layer for ADR-EL-017 | process | S | normal | T-P7-04 |
| [T-P7-EXIT](tasks/T-P7-EXIT-p7-exit.md) | P7 exit: cutover complete | process | S | critical-path | T-P7-04, T-P7-05, T-P7-06 |
