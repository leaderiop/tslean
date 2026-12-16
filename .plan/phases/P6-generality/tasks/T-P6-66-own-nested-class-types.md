---
id: T-P6-66
title: "A class type of the module's own namespace or function maps by its declaration, never to the top-level class record of the same name"
phase: P6
lane: front
status: in-progress
owner: wf93-impl-T-P6-66
claimed_at: "2026-12-16T12:57:23Z"
size: S
priority: normal
depends_on: [T-P6-47]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/own-nested-class-types.test.ts"
  - "packages/front/test/fixtures/own-nested-class-types/**"
  - "fixtures/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-012]
evidence: []
---

# T-P6-66 — A nested class of the module's own scope maps by its declaration, never by its name

> **Status:** `in-progress` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-47](T-P6-47-imported-class-types.md) (same function: `mapType`'s class lookup in `packages/front/src/types.ts`, §8.1 rule 3)
> **Filed by:** T-P6-47 (wf88-impl-T-P6-47, 2026-12-16), from its reviewer's finding (wf88-rev-T-P6-47), PROTOCOL §6 step 5. Pre-existing on `main`, not T-P6-47's change.

## Goal

A type that names a class declared inside a namespace or a function of the SAME module maps to that class's own verdict
(a refusal: such a class has no record), never to the record of the module's top-level class that shares its name.

## Why

`mapType` resolves a named type through the name-keyed caches of the module's collection (`caches(ctx).ids` by the symbol
name). The collection registers only top-level declarations, so a nested class `NS.Point` (or a function-local `Point`)
finds the top-level `Point`'s id. Reviewer probe (wf88-rev-T-P6-47, 2026-12-16): `owner.ts` declares a top-level
`class Point { readonly x!: number; readonly y!: number }` and `namespace NS { export class Point { readonly q!: boolean } }`;
`export function ownNs(p: NS.Point): NS.Point` in `owner.ts` maps to `{ k: "ref", decl: "t:owner.ts#Point" }` (the record
`{ x, y }` of an unrelated class) on `main` and on T-P6-47's branch: a silent wrong translation. T-P6-47 fixed the same
collision for a class of ANOTHER module (it refuses a class that is not a top-level statement of its module, TSL-E107);
this task fixes the module's own path.

## Read first

- `packages/front/src/types.ts`: the name-keyed lookup at the top of `mapType`, `importedClassType` (T-P6-47's
  top-level-declaration check), pass 4 of `collectTypeDeclsOnce`
- T-P6-47's handoff (the reviewer's probe)

## Deliverables

- the own-module name-keyed path admits a class's record only when the type's symbol's declaration is the top-level
  declaration the record was made from; a nested class of the module is refused TSL-E107 naming why (the same wording as
  T-P6-47's cross-module refusal where it applies), never mapped to another declaration's record
- the same check for any other name-keyed declared type that can be shadowed by a nested declaration of the same name
  (an interface or an enum in a namespace), or a note in the handoff showing why it cannot collide
- tests in `packages/front/test/own-nested-class-types.test.ts`: a namespace class and a function-local class sharing a
  top-level record class's name, at a parameter, a field and a return type

## Instructions

1. Test first: the reviewer's probe as a fixture.
2. Compare the type symbol's primary declaration with the top-level declaration behind the cached id before returning
   the `ref`; refuse otherwise.
3. Re-run the census.

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/own-nested-class-types.test.ts` → exit 0
- [ ] `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88); the handoff lists every group that moved
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Key by declaration, not name (T-P6-05, T-P6-47).
- A top-level class merged with an interface is already refused; do not re-admit it.

## Out of scope

- Admitting nested classes as records (a namespace or a function-local class has no record in v0).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-16 · wf88-impl-T-P6-47 · created (filed, PROTOCOL §6 step 5)
- Filed from T-P6-47's review (wf88-rev-T-P6-47, finding 3): the own-module name-keyed path maps a nested class to the top-level record of the same name, pre-existing on `main`.
