---
id: T-FLOW-22
title: "The opaque-site relation relates a generic parameter through its constraint, not through the instantiated type"
phase: FLOW
lane: front
status: in-progress
owner: impl-flow22
claimed_at: 2026-10-11T02:23:25Z
size: M
priority: critical-path
depends_on: [T-FLOW-11, T-FLOW-18, T-CHK-13, T-CHK-14, T-CHK-15, T-CHK-24]
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/tsapi.test.ts"
  - "packages/front/test/call-flows.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/fixtures/call-flows/**"
  - "packages/front/test/fixtures/generic-constraint/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-237
decision: [D-02, D-09]
findings: [C01.16]
fulfils: []
relates: [T-FLOW-11, T-CHK-01, T-CHK-13]
---

# T-FLOW-22 — relate a generic parameter through its constraint

> **Filed 2026-10-05 under PROTOCOL §6.5** (`[filer-constraint]`) from the T-FLOW-11 review. T-FLOW-11 is claimed / in review and is not amended: this task depends on it (it edits `call-flows.ts` after it).

## Goal
At an opaque site whose callee parameter is a type parameter with a constraint (`<T extends Iterable<Len>>(x: T)`), the relation of T-FLOW-11 relates the argument to the CONSTRAINT as declared, not to the instantiated parameter type, so the flow rules (widening, element conversion) apply to what the callee can actually do with the value.

## Why
T-FLOW-11's relation reads the instantiated parameter (`adapter.parameterType(resolvedSignature, i)`), so for `declare function f<T extends Iterable<Len>>(x: T): void` called with `f(xs)` and `xs: ReadonlyArray<number>` it sees `ReadonlyArray<number>` and relates it as an instantiated array (rule R1) instead of a flow into `Iterable<Len>`. Closing it needs two adapter queries: (1) the UNINSTANTIATED signature (the declaration's own parameter types, with type parameters left as parameters); (2) the base constraint of a type parameter (the native API has `getBaseConstraintOfType`; the adapter's brands are closed, so both are added to `tsapi.ts` with `certain` wrappers, per the front-end invariant that every adapter read is `certain`-wrapped or listed in the lower-panic scan's BARE/UNREACHED lists). Only package callees can hit it today: no catalogue callee has a constrained parameter (verify with `rg` over the catalogue and record it).

## Findings addressed
- C01.16: closed (the relation goes through the constraint).

## Decision
- D-02 (one relation, one home for flow positions) and D-09 (every checker read goes through the adapter, `certain`-wrapped).

## Read first
- T-FLOW-11 task file and handoff (the relation, R1, the residual-parameter refusals); `packages/front/src/lower/call-flows.ts` (`parameterType` reads at lines ~87 and ~192).
- `packages/front/src/tsapi.ts` adapter interface (`signatureShape`, `parameterType`, `isAssignable`) and `tsapi.test.ts`; `packages/front/test/lower-panic.test.ts` (BARE/UNREACHED lists, sweep fixtures).

## Deliverables
- `tsapi.ts`: two new queries, e.g. `declaredSignature(signature): SignatureRef | undefined` (the uninstantiated signature of a resolved one) and `baseConstraint(type): TypeRef | undefined` (a type parameter's base constraint; `undefined` for an unconstrained one and for a panic). Both return typed misses, never throw; closed brands unchanged; pinned in `tsapi.test.ts` against real projects (constrained, unconstrained, multiple-constraint `T extends A & B`, `T extends U`, `U extends V`, recursive `T extends Box<T>`).
- `call-flows.ts`: when the declared parameter type is a type parameter, relate the argument to its base constraint; when the constraint chain cannot be answered (typed miss, recursive), refuse by the existing residual-parameter path (never silently fall back to the instantiated type).
- Lower-panic sweep: each new read is `certain`-wrapped; add sweep fixtures (a panicking constraint query) and extend the BARE/UNREACHED lists as required.
- `call-flows.test.ts` + fixtures: Node-vs-Lean witnesses. A `Iterable<Len>`-constrained package callee called with `ReadonlyArray<number>` (and with `Len[]`, `Set<Len>`, a tuple) is refused or converted exactly as the constraint demands; an unconstrained `T` and a constraint that the argument already satisfies stay accepted; each accepted row has a Node run, each refused row a located diagnostic.

## Interface
```ts
// tsapi.ts (added; typed misses, never throw)
declaredSignature(signature: SignatureRef): SignatureRef | undefined
baseConstraint(type: TypeRef): TypeRef | undefined
```

## Instructions
1. Write the fixtures and tests first; record the current (R1, instantiated) behaviour on main for each row.
2. Add the two adapter queries with tests and the panic-sweep entries.
3. Make the relation read the declared parameter and relate through the base constraint; keep every T-FLOW-11 row unchanged.
4. Re-run the census `cmp` and every `scripts/gen-*.mjs --check`; if goldens move, regenerate in D-11 order and justify each change.

## Tests replaced (deleted / moved)
- **New at the interface:** `tsapi.test.ts` rows for the two queries; `call-flows.test.ts` constraint rows; panic-sweep fixtures.
- **Deleted:** none expected.
- **Kept unchanged (regression guards):** every T-FLOW-11 row.

## Acceptance criteria
- [ ] `f(xs)` for `<T extends Iterable<Len>>(x: T)` with `xs: ReadonlyArray<number>` is judged against `Iterable<Len>` — `pnpm vitest run packages/front/test/call-flows.test.ts` → pass, with the Node witness
- [ ] Mutations: relating the instantiated type again, dropping the constraint-chain miss refusal, returning the constraint for an unconstrained `T`: each killed by a named test (report survivors)
- [ ] `node scripts/check-plan.mjs` exits 0
- [ ] The full `pnpm check` exits 0 with the 3 known evaluate-decision failures (touches `tsapi.ts`)

## Pitfalls
- Brands are closed: add the queries in `tsapi.ts` only; do not reach for the native checker in `call-flows.ts`.
- A lone `T` with no constraint has base constraint `unknown`/`{}`; do not treat it as a flow into `Iterable`.
- Do not widen what T-FLOW-11 refuses; this task may only turn an R1-accepted site into a related or refused one.

## Out of scope
- Constrained parameters of catalogue callees (none exist; T-BLT tasks own the catalogue).
- Generic function declarations in the extracted program itself (mono, T-CHK-14).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
