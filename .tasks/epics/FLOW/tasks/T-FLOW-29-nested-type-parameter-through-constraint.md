---
id: T-FLOW-29
title: "The opaque-site relation relates a type parameter NESTED in a parameter type through its constraint (`xs: ReadonlyArray<T>` with `T extends Len`)"
phase: FLOW
lane: front
status: in-progress
owner: wf10-impl-T-FLOW-29
claimed_at: 2026-11-30T05:03:33Z
size: M
priority: critical-path
depends_on: [T-FLOW-22, T-CHK-25, T-CHK-39, T-CHK-40, T-P5-05]
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/tsapi.test.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/fixtures/call-flows/**"
  - "packages/front/test/fixtures/generic-constraint/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02, D-09]
findings: [C01.23]
fulfils: []
relates: [T-FLOW-22, T-FLOW-11]
---

# T-FLOW-29 — relate a NESTED type parameter through its constraint

> **Filed 2026-10-11 under PROTOCOL §6.5** (`[impl-flow22]`) from the T-FLOW-22 implementation. T-FLOW-22 relates a parameter whose declared type IS a type parameter of the callee's own signature; this task covers the parameter that merely MENTIONS one.

## Goal
At an opaque site whose callee parameter type contains a constrained type parameter below its top (`declare function f<T extends Len>(xs: ReadonlyArray<T>): void`, `Box<T>`, `T[]`, `[T, T]`, `(x: T) => void`, `T | undefined`), the relation relates the argument's elements to the CONSTRAINT as declared, so `f(xss)` with `xss: ReadonlyArray<ReadonlyArray<number>>` (an array structurally is a `Len`; the callee spreads it as one) is refused, as `f1(x: T)` is after T-FLOW-22.

## Why
T-FLOW-22 reads the declared parameter and looks through it only when it is exactly an own type parameter (`parameterThrough` in `call-flows.ts`). For `takesNestedBound<T extends Len>(xs: ReadonlyArray<T>)` called with `Xss` the instantiated parameter is `ReadonlyArray<ReadonlyArray<number>>`, related to itself (R1, accepted); the pinned row is `nestedBound` in `packages/front/test/fixtures/call-flows/input.ts` (`call-flows.test.ts`: "a parameter that merely mentions the type parameter is not one ... a gap, T-FLOW-29"). Flip that row to a refusal.

The rule cannot be "walk the declared type, replace every own type parameter by its constraint": an UNCONSTRAINED own `T` below the top (`Array.from<T>(iterable: Iterable<T> | ArrayLike<T>)`, `Promise.all`'s tuple form) would read as `unknown` and make every explicit instantiation (`Array.from<Len>(xs)`, all T-FLOW-11 rows) vacuous. A constrained one needs its constraint; an unconstrained one needs its INSTANTIATION (the inferred or explicit type argument), which the closed adapter does not expose.

Also corrects a premise of T-FLOW-22 and spec 007 §6: catalogue callees DO have constrained type-parameter parameters (`Object.assign<T extends {}, U>`, `Object.freeze<T ...>`, `Promise.all<T extends readonly unknown[] | []>`, `Object.create`). T-FLOW-22 pins that their constraints hold no declared record, so none is newly refused (`call-flows.test.ts`, "a library callee with a constrained type parameter"); the nested case must keep that.

## Findings addressed
- C01.23: closed (nested occurrences of a constrained own type parameter are related through the constraint).

## Decision
- D-02 (one relation) and D-09 (every checker read through the adapter, `certain`-wrapped).

## Read first
- T-FLOW-22 handoff and `parameterThrough` / `Through` in `packages/front/src/lower/call-flows.ts`; the adapter queries `declaredSignature`, `baseConstraint`, `declaresConstraint`, `signatureShape(...).typeParameters` in `tsapi.ts`.
- `relate` (the rule order) and `libContainerRule` / `tupleRule` / `signatureRule` / `indexRule`, where a nested type parameter is first met.

## Deliverables
- An adapter way to know, for each own type parameter of the declared signature, its instantiation at the call (a query such as `typeArgumentsOf(signature): readonly { parameter: TypeRef, argument: TypeRef }[]`, or a structural matching of the declared parameter against the instantiated one through `typeArguments`/`unionParts`/`properties`), typed misses, never a throw, `certain`-wrapped, pinned in `tsapi.test.ts` against a real project.
- `call-flows.ts`: the relation walks the DECLARED parameter type with a substitution (a constrained own type parameter becomes its base constraint, an unconstrained one its instantiation); a parameter that mentions no constrained own type parameter is related exactly as before (byte-identical T-FLOW-11 and T-FLOW-22 rows).
- Lower-panic sweep fixtures for every new read; Node-vs-Lean witnesses: array of arrays, `Set`, tuple, option, function-typed parameter, with an accepted control per shape.

## Acceptance criteria
- [ ] `nestedBound` is refused TSL-E305 located at the argument, with a Node witness (`{ ...[1, 2] }.length` is `undefined`)
- [ ] Every T-FLOW-11 and T-FLOW-22 row is unchanged, and the constrained catalogue callees stay accepted
- [ ] Mutations (substitution dropped, an unconstrained parameter read as `unknown`, instantiation read for a constrained one): each killed by a named test
- [ ] `node scripts/check-plan.mjs` exits 0; the full `pnpm check` exits 0 with the 3 known evaluate-decision failures

## Out of scope
- Constrained parameters of the program's own generic functions (mono, T-CHK-14).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
