---
id: T-P6-803
title: "A type that the package `effect` declares and that we do not model counts as known: a type predicate in it is named by no assumption"
phase: P6
lane: front
status: done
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

- [x] `npx vitest run packages/front/test/type-predicates-effect.test.ts packages/front/test/type-predicates-named.test.ts` → exit 0; each way is red before the repair
- [x] On the installed Effect 4 the same declarations are extracted before and after, and no program gains an entry without a predicate in its types
- [x] Hand-applied mutants of the reading code are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T05:42Z · obj-O7-rev-421 · claimed → review
- Did: `effect-types.ts` says which types of Effect the model knows (`isModelledType`: `Effect`, `Layer`, `Option`, `Result`) and what Effect declares (`isOfEffect`). `predicate-uses.ts` asks it and has no package name of its own. Of a data class the declared fields are looked into (`dataClassOfType`). The module in front of `Effect.map(e, g)` is no value that is handed over. Second commit, by order of the coordinator: the name of the package is a criterion of the guard of core seams (CCR-EL-819).
- Acceptance: `npx vitest run packages/front/test/type-predicates-effect.test.ts packages/front/test/type-predicates-named.test.ts` exit 0. With the old rule put back as a mutant, 19 rows fail.
- Tree: 78fcd3418bb23ccdc38be8b7d7d5108813b906da; base 641132212 (place 2). The same change to sources and spec was read by the reviewer on c34bf8a63; the rebase changed two lists in tests.
- Baseline-only: no
- Comparison with the installed Effect 4.0.0-rc.117: each exported type with simple arguments, 2373 forms, 394 accepted: the same outcomes and entries before and after (run before the step for data classes was added; 13 names had no valid form). 46 programs with errors, services, layers, schemas and brands, nine packages of qadi and two fixture projects: the same. Without the step for data classes each class on `Data.TaggedError` had a needless entry.
- Probes: 18 mutants by hand of the reading code, 16 killed, one of them by a row added for it. Two change nothing that can be seen: the name ignored in a modelled module (its other types are refused TSL-E401), and a version out of range counted (refused TSL-E408). Five of the guard, all killed.
- Also ran on dd1b04c8f: type check of packages and tests, front hygiene, plan lint, lean seam, all guard files, the import layers: 946 tests passed.
- Not run: the whole front suite (queued at this entry), the translate and cli suites, emission, foreign proofs.
- Regenerated artifacts: unchanged; no recording was made, and none is known to change.
- Flakes: none
- Evidence: commits 71f9a71d7, 7dd19da78, dd1b04c8f
- Deviations: 1. 71f9a71d7 alone does not type-check (two TS2769 in `effect-types.ts`); dd1b04c8f repairs it.
- Open: `packages/front/src/types/brand.ts` recognises the `Brand` of Effect by a file path of its own. Run with effect 3.10.0, `string & Brand<"Id">` is extracted without TSL-E408; from a folder of another name at 4.0.0 it is refused TSL-E108. It stands openly in the list and is not changed here.
- Next: the suites run in the gate of the landing.

### 2027-01-01T06:31Z · obj-O7 · review → done (head 54de50327)
- Read: the three code commits by `range-diff` are the ones I accepted on 0821b7742; the plan commit differs in the plan only. Of 9ef50663e (T-P6-499, one row of `helper-ends.test.ts`, in the same branch) I read the two lines and give no verdict: the coordinator ordered it.
- Own checks, on 0821b7742 and before: 46 programs on Effect 4 and 11 on effect 3.1.0, type check, 334 tests in four files. A first head failed the type check, which the author found before I did.
- Whole suites: run by landing place 1 on 934308527 (with T-P6-269), not by me: 23 checks green; front 397 files, 23,376 tests; translate 460 files, 5,861; cli 125 files, 3,100; drt 51 files, 1,114 and 1 skipped.
- Open: none here; `brand.ts` is T-P6-807.
