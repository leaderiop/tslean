---
id: T-P6-206
title: "An interface of the program named `Set` or `Map` is taken for the library's: a parameter of `interface Set<T> { size: number }` is extracted as a JavaScript `Set`"
phase: P6
lane: front
status: in-progress
owner: wf180-impl-T-P6-206
claimed_at: 2026-12-25T17:29Z
size: M
priority: critical-path
depends_on: [T-P6-205]
human_gate: null
touches:
  - "packages/front/src/types/structural.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/library-container-names.test.ts"
  - "packages/front/test/fixtures/library-container-names/**"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/src/origin.ts"
  - "packages/front/test/tsapi.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/panic-survivors/input.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/adapters/async.ts"
  - "packages/front/test/string-or-array-unions.test.ts"
  - "packages/front/test/string-or-date-union.test.ts"
  - "packages/front/test/fixtures/string-or-array-unions/edge.ts"
  - "packages/front/test/fixtures/string-or-date-union/own-type.ts"
  - "packages/front/test/fixtures/string-or-date-union/own-generic.ts"
  - "packages/front/test/fixtures/branded-string-intersection/input.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-206 — the library's containers are known by their declaration

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf173-impl-T-P6-205`: found while looking for other decisions by name (T-P6-205, instruction 3). Older than T-P6-205.

## Goal
A type is the library's `Map`, `Set`, `Record`, `Array`, `Date` or `Promise` only when the library declares it. A declaration of the program that shares the name is what the program declares.

## Why
Measured on 7c48dce65, in a module, type-valid:

```ts
export {}
interface Set<T> { readonly size: number; readonly v: T }
interface Map<K, V> { readonly size: number; readonly k: K; readonly v: V }
export function setSize(x: Set<string>): boolean { return x.size >= 0 }       // extracted, x is `{ k: "set", elem: str }`
export function mapSize(x: Map<string, number>): boolean { return x.size >= 0 } // refused TSL-E214
```

`setSize({ size: -1, v: "" })` is `false` in JavaScript, and no value of the model's `set` has that size, so a claim over the extracted function does not hold for the program. `mapSize` refuses a record the subset admits. An `interface Array<T>` and an `interface Date` of the module map to their records already.

`referenceName` gives the name of the type's symbol, and its readers compare that name alone. The type mapper asks it for the containers (`structural.ts`, `map-type.ts`), and so do the call-flow relation (`call-flows.ts`) and the lowering (`expr.ts`, `ITERABLE_REFERENCES` and `Promise`). T-P6-205 corrected one reader, the target of a type alias (`mapAliasTargetNode`), with `isEsDeclaration`.

## Read first
- Every use of `referenceName` in `packages/front/src` (`rg -n referenceName packages/front/src`), its definition in `tsapi.ts`, and `isEsDeclaration` in `origin.ts`

## Instructions
1. Record `setSize` and `mapSize` red, with a field, an element, an alias and an instantiation of each such interface, and the same for a class and for a declaration of another module.
2. Answer the question once, for every reader: a query that gives the name of a library type only when the library declares it. Do not add a check at each reader.
3. Keep `Record<K, V>`, a mapped type with no target: its own symbol is the library's.
4. An interface a script merges with the library's (`interface Set<T> { extra: number }` in a script) has declarations of both. Decide it, and test it.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/library-container-names.test.ts packages/front/test/types.test.ts packages/front/test/lower-panic.test.ts` → exit 0, the first one red before the fix
- [ ] No reader compares the name of a type with a library name without its declaration (`rg`, the list in the handoff)
- [ ] The goldens and corpus checks exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- New library types.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
