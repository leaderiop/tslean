# P15 — The outside world

> **Goal:** hosts, protocols, generators, JSX and decorators, each when a user needs it.
>
> Phase 8 of the [coverage study](../../reports/coverage-study-2026-12-26.md) (section 5). Expected effect: not measurable on the present corpus. Decided by [D-31](../../../.tasks/decisions/D-31-coverage-programme.md).

## Entry criteria
Each task's own `depends_on`. No task that widens the accepted code starts before the two gates T-P6-316 and T-P6-332. The next phase waits for the measure task of this one, not for its exit, because phase exits wait for the deferred mutation runs (D-21).

## Exit gate
[KPI-GATES › P15 exit](../../KPI-GATES.md).

## Tasks

(Status lives in each task file and in [TRACKER](../../TRACKER.md); this table is static.)

| ID | Task | Lane | Size | Priority | Depends on |
|---|---|---|---|---|---|
| [T-P15-01](tasks/T-P15-01-host-contracts.md) | Contracts for `fetch`, files, `process`, streams and the DOM | adapters | L | normal | T-P11-25, T-P11-26, T-P14-04 |
| [T-P15-02](tasks/T-P15-02-iterators-and-generators.md) | Iterator objects, `m.keys()`, `Iterable<T>`, generators and `for await` | translate | L | normal | T-P14-06 |
| [T-P15-03](tasks/T-P15-03-effect-api.md) | More of the Effect API: `pipe`, `tap`, `forEach`, `Layer`, `Option.*`, `Schedule` | adapters | L | normal | T-P11-21, T-P9-08 |
| [T-P15-04](tasks/T-P15-04-jsx-study.md) | Study: JSX as function calls | evidence | M | normal | T-P14-06 |
| [T-P15-05](tasks/T-P15-05-decorators-and-using.md) | Study: a fixed list of decorators, and `using` | evidence | M | normal | T-P12-06 |
| [T-P15-06](tasks/T-P15-06-protocol-export.md) | Export an async model to Quint or Veil, for protocols between services | evidence | L | normal | T-P14-03 |
| [T-P15-07](tasks/T-P15-07-separation-logic.md) | Separation logic for linked structures | lean | L | normal | T-P12-03 |
| [T-P15-08](tasks/T-P15-08-remaining-library.md) | Typed arrays, `Temporal`, the common well-known symbols, `extends Map`, CommonJS `export =` | lean | L | normal | T-P14-06 |
| [T-P15-09](tasks/T-P15-09-p15-measure.md) | Measure P15: the score by module and by library, and an adversarial study of what the phase accepts | evidence | M | critical-path | T-P15-03 |
| [T-P15-EXIT](tasks/T-P15-EXIT-p15-exit.md) | P15 exit: the outside world | process | S | critical-path | T-P15-03, T-P15-09 |
