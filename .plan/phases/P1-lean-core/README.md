# P1 — TsLean Lean library

> **Goal:** a foundational Lean library that every generated file imports: the `JsResult` carrier, the exact-where-possible `JsNum`, UTF-16 `JsString`, ECMAScript built-in models (Array, Map, Set, Math, Object), spec lemmas, and the `TsLean.Spec` facade over VC generation. Every built-in is checked against **Node itself** through generated grid tests.
>
> **Feasibility is proven:** EV-22 proves a TS-shaped checked-arithmetic loop in the chosen carrier on Lean 4.34.0, with no `sorry` (`mvcgen` + `simp_all` + `grind`). EV-07/EV-21 fix the carrier and the toolchain constraints.

## Entry criteria
T-M0-02 done (pins). ADR-EL-007…010 authored (Proposed). This phase runs **in parallel with P0**: it doesn't depend on the TypeScript front-end.

## Exit gate
[KPI-GATES › P1 exit](../../KPI-GATES.md#p1-exit-t-p1-exit-lean-library).

## Rules
No Mathlib. No `axiom`/`sorry`/`admit`/`native_decide`. Every public def has a docstring naming its JS counterpart and ECMA-262 section. User-facing proofs go through `TsLean.Spec` only ([reference/LEAN-carrier-notes.md](../../reference/LEAN-carrier-notes.md)).

## Tasks

(Status lives in each task file and in [TRACKER](../../TRACKER.md); this table is static.)

| ID | Task | Lane | Size | Priority | Depends on |
|---|---|---|---|---|---|
| [T-P1-01](tasks/T-P1-01-lake-setup.md) | Lake libraries, test harness and the axiom gate | lean | S | normal | T-M0-02, T-M0-13, T-M0-10b |
| [T-P1-02](tasks/T-P1-02-jsresult.md) | JsResult carrier, JsFault, ModelError | lean | M | normal | T-P1-01 |
| [T-P1-03](tasks/T-P1-03-jsnum-spec.md) | JsNum normative semantics spec | lean | M | normal | T-M0-10b |
| [T-P1-04](tasks/T-P1-04-jsnum-impl-grid.md) | JsNum implementation and Node-derived grid tests | lean | L | normal | T-P1-02, T-P1-03 |
| [T-P1-05](tasks/T-P1-05-number-justification.md) | Number-model justification and boundary evidence (TCB note) | lean | S | normal | T-P1-04 |
| [T-P1-06](tasks/T-P1-06-jsstring.md) | JsString (UTF-16) implementation, spec and grids | lean | L | normal | T-P1-04 |
| [T-P1-07](tasks/T-P1-07-array-builtins.md) | Array built-ins with spec and monotonicity lemmas | lean | L | normal | T-P1-04 |
| [T-P1-08](tasks/T-P1-08-map-set-math-object.md) | Map, Set, Math and Object built-ins | lean | M | normal | T-P1-06 |
| [T-P1-09](tasks/T-P1-09-spec-facade.md) | `TsLean.Spec` VC facade and example proofs | lean | M | normal | T-P1-07 |
| [T-P1-10](tasks/T-P1-10-fixpoint-reasoning.md) | Reasoning about `partial_fixpoint` loops (termination and correctness) | lean | L | normal | T-P1-09 |
| [T-P1-11](tasks/T-P1-11-lean-canary.md) | Lean canary and toolchain upgrade policy | lean | S | normal | T-P1-09 |
| [T-P1-12](tasks/T-P1-12-p1-normative.md) | Normative layer for P1 ADRs | lean | S | normal | T-P1-06, T-P1-08, T-P1-09 |
| [T-P1-EXIT](tasks/T-P1-EXIT-p1-exit.md) | P1 exit: gates, report, ADRs Accepted | lean | S | normal | T-P1-05, T-P1-06, T-P1-08, T-P1-10, T-P1-11, T-P1-12, T-M0-EXIT |
