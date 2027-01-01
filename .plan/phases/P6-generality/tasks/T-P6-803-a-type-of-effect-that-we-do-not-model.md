---
id: T-P6-803
title: "A type that the package `effect` declares and that we do not model counts as known: a type predicate in it is named by no assumption"
phase: P6
lane: front
status: claimed
owner: obj-O7-rev-421
claimed_at: 2027-01-01T04:40Z
size: S
priority: critical-path
depends_on: [T-P6-288, T-P6-801]
human_gate: null
touches:
  - "packages/front/src/predicate-uses.ts"
  - "packages/front/src/adapters/effect-types.ts"
  - "packages/front/test/type-predicates-named.test.ts"
  - "packages/front/test/type-predicates-effect.test.ts"
  - "tests/import-layers.test.ts"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "packages/translate/test/recorded/**"
  - "spec/components/013-tsl-report.md"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "spec/CHANGES.md"
  - "spec/changes/CCR-EL-813.md"
  - "spec/changes/CCR-EL-819.md"
  - "packages/cli/test/helper-ends.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-813
---

# T-P6-803 — A type of `effect` that we do not model is looked into like one of any package

> **Filed 2027-01-01 under PROTOCOL §16** (O6) by obj-O7-rev-421, on the order of the coordinator. Found in the work on the seams of Effect (T-P6-793).

## Goal

A type predicate that stands in a type of the package `effect` is assumed in words, as one in a type of any other package is, unless the adapter models that type.

## Why

`predicate-uses.ts` takes every type for known that a package with the name `effect` declares, and then looks only into its type arguments:
```ts
#isKnown(path) { return isEsLibraryPath(path) || declarationPackage(this.#adapter, path)?.manifest?.name === "effect" }
```
The adapter models `Effect`, `Layer`, `Option` and `Result`. With
`interface Held { readonly n: number; readonly is: (x: string | number) => x is string }` from such a package,
`export const f = (g: (o: Held) => number, o: Held): number => g(o)` has no `a:predicate.1`. From the package `pk` it has one. Node gives `"boolean"` for the type of a result that is declared `number` when `is` lies.

Found silent, each by extraction: `Held` given to a parameter; a list of a type whose predicate is a method; a generic type at `number`; inside a record of the program; `xs.map(g)`; `Effect.map(e, g)`; the package in a folder of another name; a declaration in a nested folder; a module named `Schema`.

## Plan

1. The adapter says which types it models, by the same declarations that its type mapping reads. `predicate-uses.ts` asks it and has no package name of its own.
2. Every other type of the package is looked into.
3. Each way is a row. A comparison over the types of the installed Effect 4 shows that no program is lost, and that each new entry has a cause.

## Acceptance criteria

- [ ] `npx vitest run packages/front/test/type-predicates-effect.test.ts packages/front/test/type-predicates-named.test.ts` → exit 0; each way is red before the repair
- [ ] On the installed Effect 4 the same declarations are extracted before and after, and no program gains an entry without a predicate in its types
- [ ] Hand-applied mutants of the reading code are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
