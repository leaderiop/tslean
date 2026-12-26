# P10 — Named state and identity

> **Goal:** model module variables, caches, escaping counters and `===` on objects, still with no heap.
>
> Phase 3 of the [coverage study](../../reports/coverage-study-2026-12-26.md) (section 5). Expected effect: at most 153 of 558 by the count of D-32, and 180 of 525 by the old one (upper bounds of the study). Decided by [D-31](../../../.tasks/decisions/D-31-coverage-programme.md).

## Entry criteria
Each task's own `depends_on`. No task that widens the accepted code starts before the two gates T-P6-316 and T-P6-332. The next phase waits for the measure task of this one, not for its exit, because phase exits wait for the deferred mutation runs (D-21).

## Exit gate
[KPI-GATES › P10 exit](../../KPI-GATES.md).

## Tasks

(Status lives in each task file and in [TRACKER](../../TRACKER.md); this table is static.)

| ID | Task | Lane | Size | Priority | Depends on |
|---|---|---|---|---|---|
| [T-P10-01](tasks/T-P10-01-state-carrier.md) | The Lean carrier for state: a write made before a `throw` survives (D1) | lean | L | critical-path | T-P6-331, T-P6-332 |
| [T-P10-02](tasks/T-P10-02-module-variables.md) | Module `let`, caches and registries as named cells | translate | L | critical-path | T-P9-26, T-P10-01, T-P9-15 |
| [T-P10-03](tasks/T-P10-03-escaping-counters.md) | A closure that keeps and changes its own variable: counters, `once`, `memoize` | translate | M | normal | T-P10-02 |
| [T-P10-04](tasks/T-P10-04-module-statements.md) | Top-level statements and registries: `register("a", f)` at module level | front | M | normal | T-P10-02 |
| [T-P10-05](tasks/T-P10-05-identity-unknown-bit.md) | `===` on objects gives an unknown answer, fresh for each comparison (D7) | translate | M | critical-path | T-P9-26, T-P10-01 |
| [T-P10-06](tasks/T-P10-06-p10-measure.md) | Measure P10: the score by module and by library, and an adversarial study of what the phase accepts | evidence | M | critical-path | T-P10-01, T-P10-02, T-P10-05 |
| [T-P10-EXIT](tasks/T-P10-EXIT-p10-exit.md) | P10 exit: named state and identity | process | S | critical-path | T-P10-01, T-P10-02, T-P10-03, T-P10-04, T-P10-05, T-P10-06 |
