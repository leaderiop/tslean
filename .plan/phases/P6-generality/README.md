# P6 — Generality corpus

> **Goal:** measure and demonstrate generality on **three non-Effect open-source TypeScript libraries** (chosen by the human, H-4). Run the census, rank the construct gaps, close the top ones as construct-level tasks (never idioms), and prove at least 3 meaningful properties per library end to end.

## Entry criteria
P5 exit (or at least T-P5-05/06 for async and JSON). H-4 resolved.

## Exit gate
[KPI-GATES › P6 exit](../../KPI-GATES.md#p6-exit-generality).

## Tasks

(Status lives in each task file and in [TRACKER](../../TRACKER.md); this table is static.)

| ID | Task | Lane | Size | Priority | Depends on |
|---|---|---|---|---|---|
| [T-P6-01](tasks/T-P6-01-generality-select.md) | Select and vendor the generality corpus | process | M | normal | T-M0-03 |
| [T-P6-02](tasks/T-P6-02-generality-census.md) | Generality census and construct-gap ranking | front | M | normal | T-P6-01, T-P2-12 |
| [T-P6-03a](tasks/T-P6-03a-generality-proofs-a.md) | Demo properties on generality library A | translate | L | critical-path | T-P6-02, T-P4-05, T-PS-07, T-P5-05, T-P5-06 |
| [T-P6-03b](tasks/T-P6-03b-generality-proofs-b.md) | Demo properties on generality library B | translate | L | normal | T-P6-02, T-P4-05, T-PS-07, T-P5-05, T-P5-06 |
| [T-P6-03c](tasks/T-P6-03c-generality-proofs-c.md) | Demo properties on generality library C | translate | L | normal | T-P6-02, T-P4-05, T-PS-07, T-P5-05, T-P5-06 |
| [T-P6-EXIT](tasks/T-P6-EXIT-p6-exit.md) | P6 exit: generality gates | process | S | critical-path | T-P6-03a, T-P6-03b, T-P6-03c |
