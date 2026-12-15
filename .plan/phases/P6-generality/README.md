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
| [T-P6-01b](tasks/T-P6-01b-generality-readmission.md) | Re-admit the generality corpus under D-13 (H-14) | process | M | critical-path | T-P6-01 |
| [T-P6-25](tasks/T-P6-25-adr-006-types-are-an-input.md) | Amend ADR-EL-006 to "Types are an input" (H-14) | process | M | critical-path | — |
| [T-P6-26](tasks/T-P6-26-per-flag-strict-gate.md) | Per-flag strict gate (clause a) | front | S | critical-path | — |
| [T-P6-27](tasks/T-P6-27-clause-e-flag-dependent-types.md) | Clause (e): flag-dependent checker types; retire `a:compilerOption` | front | L | critical-path | T-P6-25, T-P6-26 |
| [T-P6-28](tasks/T-P6-28-extract-crash-freedom.md) | Extract crash freedom (valita regression) | front | M | normal | T-P6-01b |
| [T-P6-29](tasks/T-P6-29-census-controls-and-type-input.md) | Census controls group, retired rows, type-input line | evidence | M | critical-path | T-P6-01b, T-P6-26, T-P6-27, T-P6-28, T-P6-04 |
| [T-P6-30](tasks/T-P6-30-unary-plus.md) | Unary `+` on string and number | front | S | normal | T-P6-18 |
| [T-P6-31](tasks/T-P6-31-default-parameter-values.md) | Default parameter values | front | M | normal | T-P6-02 |
| [T-P6-32](tasks/T-P6-32-date-intl-model.md) | `Date`/`Intl` library model for @formkit/tempo | lean | L | normal | T-P6-01b |
| [T-P6-33](tasks/T-P6-33-tsl-c3-counting-definition.md) | TSL-C3 counting definition (H-15) | evidence | M | critical-path | T-P6-29 |
| [T-P6-EXIT](tasks/T-P6-EXIT-p6-exit.md) | P6 exit: generality gates | process | S | critical-path | T-P6-03a, T-P6-03b (T-P6-03c dropped, D-18) |
