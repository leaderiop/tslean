---
id: T-P6-65
title: "A substitution type (`NoInfer<T>`, a conditional's true-branch `T`) maps through its base type parameter's binding; the monomorphizer infers through it"
phase: P6
lane: front
status: in-progress
owner: wf125-impl-T-P6-65
claimed_at: 2026-12-22T08:09:05Z
size: S
priority: normal
depends_on: [T-P6-16]
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/src/types/substitution.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/substitution-base.test.ts"
  - "packages/front/test/fixtures/substitution-base/**"
  - "packages/front/test/type-parameters-in-bodies.test.ts"
  - "packages/front/test/fixtures/type-parameters-in-bodies/input.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "fixtures/README.md"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-003]
evidence: []
---

# T-P6-65 — A substitution type maps through its base type parameter's binding

> **Status:** `in-progress` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-16](T-P6-16-type-parameters-in-bodies.md)
> **Filed by:** T-P6-16 (wf90-impl-T-P6-16, 2026-12-16), its Instruction 2, which needs an adapter read that file could not take.

## Goal

A substitution type whose base is a type parameter bound by the instantiation in force maps to that binding, never to its constraint. Today `mapType` looks the binding up by the type's own symbol, and a substitution type has none, so it is refused TSL-E111 even where its base is bound. The monomorphizer's `unifyAgainst` (`packages/front/src/mono.ts`) treats a substitution as a type parameter but names it by its own (absent) symbol, so a generic function with a `NoInfer<T>` parameter has no instance at all (TSL-E122).

## Why

T-P6-16 measured it on its fixture (`packages/front/test/fixtures/type-parameters-in-bodies/input.ts` `keep`): `function keep<T>(value: T): T { const kept: NoInfer<T> = value; return kept }` called as `keep(3)` gives the instance `keep__lit(3)` refused TSL-E111 "substitution type `NoInfer<T>` is not mapped". In T-P6-16's probe `function second<T>(first: T, other: NoInfer<T>): T` called as `second(1, 2)` was refused TSL-E122 "no monomorphic call site resolved a type-argument tuple". `NoInfer` is a TypeScript 5.4 built-in alias, and the checker's substitution type is its only representation; the fix is the construct (ADR-EL-001), read through the checker adapter (ADR-EL-003), never a recognizer of the name `NoInfer`.

## Read first

- `packages/front/src/types.ts`: the `substitution`/`typeParameter` branch of `mapType` and `unboundTypeParameterDetail` (T-P6-16)
- `packages/front/src/tsapi.ts`: `CheckerAdapter` (`conditionalCheckType` is the precedent for a one-type read, T-P6-15); the TypeScript 7 API's `SubstitutionType.getBaseType()` / `getConstraint()`
- `packages/front/src/mono.ts`: `isTypeParameter`, `typeParameterName`, `unifyAgainst`

## Deliverables

- `CheckerAdapter.substitutionBase(type)`: the base type of a substitution type, `undefined` for any other type and for a panic
- `mapType`: a substitution maps as its base (a bound base gives its binding; an unbound base refuses TSL-E111 naming the base parameter and its generic, through T-P6-16's detail); never through its constraint
- `mono.ts`: a substitution in a formal unifies as its base type parameter
- tests in `packages/front/test/substitution-base.test.ts`

## Instructions

1. Add the adapter read (contained, like `conditionalCheckType`).
2. Map a substitution by mapping its base under the bindings in force; keep the refusal when the base is unread.
3. In `unifyAgainst`, name a substitution by its base parameter.
4. Tests: `keep` and `second` above are extracted with `T := num`; a substitution whose base is unbound refuses TSL-E111 naming the base `T` and its generic; a mutation that maps through the constraint fails a test.
5. Re-run the census.

## Acceptance criteria

- [ ] tests: `pnpm vitest run packages/front/test/substitution-base.test.ts` → exit 0
- [ ] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88); the handoff lists every group that moved
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Mapping through the constraint is unsound (it widens `NoInfer<T>` to `unknown`, a conditional branch's `T` to `T & string`): refuse instead.

## Out of scope

- Higher-rank type parameters (a generic function type as a field or parameter), refused TSL-E111 by T-P6-16.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-16 · wf90-impl-T-P6-16 · created (filed, PROTOCOL §6 step 5)
- Filed from T-P6-16's Instruction 2: the substitution base needs `packages/front/src/tsapi.ts`, held by T-P2-160 (claimed) at filing, so T-P6-16 refuses a substitution (never widens it) and this task maps it.

### 2026-12-22 · orchestrator · depends_on -T-P2-160
- The edge existed only because T-P2-160 held `packages/front/src/tsapi.ts`. T-P2-160 is `blocked` on a runner job deferred by D-21 and no longer holds the file, so waiting would park this task until the final mutation pass. No output of T-P2-160 is needed here.
- T-P2-160 rebases over this task's `tsapi.ts` change when it resumes: keep the edit to the one adapter read.
