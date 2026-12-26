# P13 — Checked any and unknown

> **Goal:** accept `any` and `unknown` as one universal value that is tested at each typed use.
>
> Phase 6 of the [coverage study](../../reports/coverage-study-2026-12-26.md) (section 5). Expected effect: at most 264 of 558 by the count of D-32, and 289 of 525 by the old one (upper bounds of the study). Decided by [D-31](../../../.tasks/decisions/D-31-coverage-programme.md).

## Entry criteria
Each task's own `depends_on`. No task that widens the accepted code starts before the two gates T-P6-316 and T-P6-332. The next phase waits for the measure task of this one, not for its exit, because phase exits wait for the deferred mutation runs (D-21).

## Exit gate
[KPI-GATES › P13 exit](../../KPI-GATES.md).

## Tasks

(Status lives in each task file and in [TRACKER](../../TRACKER.md); this table is static.)

| ID | Task | Lane | Size | Priority | Depends on |
|---|---|---|---|---|---|
| [T-P13-01](tasks/T-P13-01-universal-value.md) | One universal value in Lean: a case for each kind of JavaScript value, with a hidden rest for objects | lean | L | critical-path | T-P12-10, T-P11-18, T-P8-03, T-P6-331 |
| [T-P13-02](tasks/T-P13-02-any-at-each-use.md) | A written `any` is tested at each typed use: reads, calls, operators, assignments | translate | L | critical-path | T-P13-01 |
| [T-P13-03](tasks/T-P13-03-unknown-by-the-same-rule.md) | `unknown`, `catch (e: any)` and `JSON.parse` without `as` use the universal value; the 14 special-case tasks close with it | translate | L | critical-path | T-P13-02 |
| [T-P13-04](tasks/T-P13-04-zod-parse-core.md) | zod's `getParsedType` and the parse core, end to end | evidence | L | normal | T-P13-02, T-P12-05 |
| [T-P13-05](tasks/T-P13-05-p13-measure.md) | Measure P13: the score by module and by library, and an adversarial study of what the phase accepts | evidence | M | critical-path | T-P13-01, T-P13-02, T-P13-03 |
| [T-P13-EXIT](tasks/T-P13-EXIT-p13-exit.md) | P13 exit: checked any and unknown | process | S | critical-path | T-P13-01, T-P13-02, T-P13-03, T-P13-04, T-P13-05 |
