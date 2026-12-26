# P14 — Async

> **Goal:** give `await` a real meaning: safe forms first, then yield points.
>
> Phase 7 of the [coverage study](../../reports/coverage-study-2026-12-26.md) (section 5). Expected effect: at most 558 of 558 by the count of D-32, and 387 of 525 by the old one (upper bounds of the study; 558 is true by construction). Decided by [D-31](../../../.tasks/decisions/D-31-coverage-programme.md).

## Entry criteria
Each task's own `depends_on`. No task that widens the accepted code starts before the two gates T-P6-316 and T-P6-332. The next phase waits for the measure task of this one, not for its exit, because phase exits wait for the deferred mutation runs (D-21).

## Exit gate
[KPI-GATES › P14 exit](../../KPI-GATES.md).

## Tasks

(Status lives in each task file and in [TRACKER](../../TRACKER.md); this table is static.)

| ID | Task | Lane | Size | Priority | Depends on |
|---|---|---|---|---|---|
| [T-P14-01](tasks/T-P14-01-safe-async-forms.md) | Async forms that share no state: `return f()`, `Promise.all(xs.map(f))`, async lambdas, `Promise.resolve`, async methods | translate | L | critical-path | T-P12-10, T-P14-02 |
| [T-P14-02](tasks/T-P14-02-scheduler-replay.md) | A controlled scheduler that runs an async function in many orders | drt | L | critical-path | T-P12-10 |
| [T-P14-03](tasks/T-P14-03-yield-points.md) | Yield points in Lean: `await` lets other code run, and facts about shared state are checked again | lean | L | critical-path | T-P14-01, T-P14-02, T-P12-02 |
| [T-P14-04](tasks/T-P14-04-shared-state-across-await.md) | Emit yield points: caches, `race`, `new Promise`, `.then`, timers | translate | L | critical-path | T-P14-03, T-P12-03 |
| [T-P14-05](tasks/T-P14-05-async-modules.md) | Top-level `await` and `import("./x")` with a literal path | front | M | normal | T-P14-04 |
| [T-P14-06](tasks/T-P14-06-p14-measure.md) | Measure P14: the score by module and by library, and an adversarial study of what the phase accepts | evidence | M | critical-path | T-P14-01, T-P14-02, T-P14-03, T-P14-04, T-P13-05 |
| [T-P14-EXIT](tasks/T-P14-EXIT-p14-exit.md) | P14 exit: async | process | S | critical-path | T-P14-01, T-P14-02, T-P14-03, T-P14-04, T-P14-05, T-P14-06, T-P9-05, T-P9-07, T-P9-08, T-P9-09, T-P9-10, T-P9-11, T-P9-12, T-P9-13, T-P9-14, T-P10-02, T-P10-05, T-P11-05, T-P11-12, T-P11-13, T-P11-15, T-P11-16, T-P11-18, T-P11-20, T-P11-21, T-P12-03, T-P12-04, T-P12-05, T-P12-07, T-P12-08, T-P12-09, T-P13-02, T-P13-03, T-P13-04 |
