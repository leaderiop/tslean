# P12 — Classes and shared objects

> **Goal:** accept classes with constructors, dispatch and mutable fields, and give really shared objects a heap.
>
> Phase 5 of the [coverage study](../../reports/coverage-study-2026-12-26.md) (section 5). Expected effect: at most 225 of 558 by the count of D-32, and 256 of 525 by the old one (upper bounds of the study). Decided by [D-31](../../../.tasks/decisions/D-31-coverage-programme.md).

## Entry criteria
Each task's own `depends_on`. No task that widens the accepted code starts before the two gates T-P6-316 and T-P6-332. The next phase waits for the measure task of this one, not for its exit, because phase exits wait for the deferred mutation runs (D-21).

## Exit gate
[KPI-GATES › P12 exit](../../KPI-GATES.md).

## Tasks

(Status lives in each task file and in [TRACKER](../../TRACKER.md); this table is static.)

| ID | Task | Lane | Size | Priority | Depends on |
|---|---|---|---|---|---|
| [T-P12-01](tasks/T-P12-01-placement-by-type.md) | Which types live in the heap: decided for the whole program, with the line that caused it (D2) | front | L | critical-path | T-P10-06, T-P8-01 |
| [T-P12-02](tasks/T-P12-02-heap-library.md) | A typed heap in Lean: one map per class, addresses as identity, and a border theorem to the pure version | lean | L | critical-path | T-P8-02, T-P10-01, T-P11-01 |
| [T-P12-03](tasks/T-P12-03-shared-objects.md) | Emit the heap: shared mutable objects, cycles, elements written in a loop, objects as keys | translate | L | critical-path | T-P12-02, T-P12-01 |
| [T-P12-04](tasks/T-P12-04-constructors.md) | Constructors, `super(…)`, parameter properties, optional fields and field initializers | translate | L | critical-path | T-P10-06, T-P11-01 |
| [T-P12-05](tasks/T-P12-05-class-sums.md) | Class tag, dispatch and `instanceof`: one sum per hierarchy, one dispatcher per method | translate | L | critical-path | T-P12-04, T-P11-15, T-P11-01 |
| [T-P12-06](tasks/T-P12-06-class-members.md) | Getters, setters, `accessor`, `#private`, static and mutable fields, `this` parameters, `bind` of a known method | translate | L | normal | T-P12-05, T-P12-03 |
| [T-P12-07](tasks/T-P12-07-classes-member-by-member.md) | One unsupported member refuses the whole class: accept classes member by member | front | M | critical-path | T-P12-04, T-P6-319 |
| [T-P12-08](tasks/T-P12-08-generic-classes.md) | Generic classes and generic bases | translate | L | normal | T-P12-05, T-P11-22 |
| [T-P12-09](tasks/T-P12-09-namespaces-symbols-getters.md) | Namespaces with values, symbols, getters in object literals, local classes and class expressions | front | M | normal | T-P12-06 |
| [T-P12-10](tasks/T-P12-10-p12-measure.md) | Measure P12: the score by module and by library, and an adversarial study of what the phase accepts | evidence | M | critical-path | T-P12-01, T-P12-02, T-P12-03, T-P12-04, T-P12-05, T-P12-07 |
| [T-P12-EXIT](tasks/T-P12-EXIT-p12-exit.md) | P12 exit: classes and shared objects | process | S | critical-path | T-P12-01, T-P12-02, T-P12-03, T-P12-04, T-P12-05, T-P12-06, T-P12-07, T-P12-08, T-P12-09, T-P12-10 |
