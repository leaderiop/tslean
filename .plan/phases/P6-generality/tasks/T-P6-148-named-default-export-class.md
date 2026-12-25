---
id: T-P6-148
title: "The record of `export default class C` has the id `#default`, and its members look for `#C`"
phase: P6
lane: front
status: done
owner: wf149-impl-T-P6-148
claimed_at: 2026-12-24T23:19Z
size: S
priority: normal
depends_on: [T-P6-130]
human_gate: null
touches:
  - "packages/front/src/types/collect.ts"
  - "packages/front/test/named-default-export-class.test.ts"
  - "packages/front/src/types/structural.ts"
  - "packages/front/test/refused-class-record-row.test.ts"
  - "packages/front/src/types/classes.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/literal-range.ts"
  - "packages/front/test/fixtures/panic-packages/rest/index.d.ts"
  - "packages/front/test/fixtures/panic-packages/rest/input.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-148 — a named class that is the default export

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf145-impl-T-P6-130`, which met it in a probe.

## Goal
The record of `export default class C` has the id `t:<file>#C`, the id of the class's outcome row, and the members and the constructor of the class are extracted as they are without `default`.

## Why
Measured on `main` `28a5de1e3`:

```ts
// a.ts
export default class C { readonly v: number
  constructor(v: number) { this.v = v }
  m(): number { return this.v } }
export const f = (c: C): number => c.v
// b.ts
import C from "./a.ts"
export const g = (c: C): number => c.v
```

- The program holds the record `t:src/a.ts#default` and none `t:src/a.ts#C`. `collectTypeDecls` names a declaration by its symbol (`symbolName`), which is `default` here; `lowerClass` names it by its identifier.
- `C.constructor` and `C.m` are refused `TSL-E217` ("uses t:src/a.ts#C, and it is not extracted"), the row `t:src/a.ts#C` is `extracted`, `f` is `extracted` over `#default`, and `g` is refused `TSL-E107` ("its module declares no record for it").
- A refused record is reported as `class default is refused, …`.

No wrong program was seen: the code is refused, or reads the record that is there.

## Read first
- The gathering loop of `collectTypeDeclsOnce` in `packages/front/src/types/collect.ts`; `lowerClass` and `refusedOwnRecord` in `packages/front/src/lower/module.ts`; `isOwnTopLevel` and `recordClassOf` in `packages/front/src/types/classes.ts`

## Instructions
1. Name the collected class by its identifier, and find every cache that is asked with the symbol's name (`ids`, `aliases`): a reference to the class has the symbol `default`. Amend `touches` when a lookup outside `collect.ts` must change.
2. Check `export default interface I` the same way, and record what it does.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/named-default-export-class.test.ts` → exit 0, red before the fix: the example above, from its own module and from another one
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/front` → exit 0
- [x] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- A class without a name (T-P6-130: its row is refused).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T23:31Z · wf149-impl-T-P6-148 · in-progress → review
- Did: `packages/front/src/types/collect.ts` names a collected declaration by its identifier when its symbol is `default`, and holds its id or its refusal in the name caches under both names (`cacheNames`, `cacheId`, `cacheRefusal`): the reference sites (`map-type.ts`, `naming.ts`) ask with the symbol's name, so none of them changed. A class and an interface merge when they share either name: `export default class C` and `export default interface J` are one symbol, and C is still refused as a merged class. `packages/front/src/types/structural.ts` (`declaredInterfaceName`) names an imported callable interface by its identifier in its refusal. New `packages/front/test/named-default-export-class.test.ts` (16 rows); the row of `refused-class-record-row.test.ts` that pinned `class default is refused` now says `class C is refused`.
- Instruction 2, `export default interface I`: it had the same defect in part. Its record was `t:<file>#default` while its row was `t:<file>#I`; its users were extracted over `#default`. It now has the record `t:<file>#I`.
- Behaviour: for 11 kinds of class and interface (admitted, derived, refused in each way, an error class, a tagged data class) the module and an importing module give the same rows, records and diagnostics as with a plain `export`. A call `c.m()` is `TSL-E213` with and without `default`: not part of this task.
- Acceptance:
  - `npx vitest run packages/front/test/named-default-export-class.test.ts packages/front/test/refused-class-record-row.test.ts` → exit 0, 39 passed. The new file is red with the `packages/front/src` of `main`
  - mutants → 15 of 15 killed (Probes)
  - `npx vitest run packages/front` → not run: the reviewer's (§9.2)
  - `pnpm check` exits 0 → deferred to the sentinel (§9.2)
  - 15 affected files of `packages/front/test` (class-*, merged-class-*, imported-class-types, own-nested-class-types, adapter-effect, alias-chains, types, empty-tuple, record-class-wider-value, unbuilt-class-initialiser, refused-class-record-row, lower-panic-classes) with `--maxWorkers=4` → exit 0, 441 passed
  - `npx vitest run tests/vitest-projects.test.ts packages/front/test/named-default-export-class.test.ts` → exit 0
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-148` → exit 0
  - `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check` → exit 0 each
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>` for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 82-lean-seam, 88-census-generality-fresh → exit 0 each
- Tree: 470b89e31329341e323cfd93bbdb51bdee86eb88 (commit 5d114f151, before this handoff); base 40f11780d
- Baseline-only: not applicable (no full check, §9.2)
- Probes (mutation → a row that fails; "parity" is the row of that kind in the `it.each`):
  - no `default` key → "has the record of its name"; `default` as the first name → the same; the name taken from the symbol → the same
  - identifier key only, at one site each: refusal of a set-aside declaration → "a checker panic interrupts"; callable interface, index signature, data class, error class, refused shape, refused field → parity; interface id → "an interface that is the default export"; record class id → "has the record of its name"
  - merge looked up by identifier only → "two default exports are one symbol"; the same for a set-aside interface → "a class merged with such an interface"
  - no identifier for an imported interface → parity, call signature
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this entry; `git log main..tsl/T-P6-148-named-default-export-class`
- Deviations: 1. `touches` +`packages/front/src/types/structural.ts` and +`packages/front/test/refused-class-record-row.test.ts`, by plan commit 40f11780d before the branch was committed; the one-line change of the second file was already in the worktree when the amendment was made.
- Open: the `TSL-E218` message for a use of a default export that spells an infinite literal still says ``it depends on `default` `` (`packages/front/src/literal-range.ts`): wording only, codes and rows are the same; not filed.
- Next: the reviewer runs the whole `packages/front` suite.

### 2026-12-24T23:53Z · wf149-rev-T-P6-148 · review → in-progress (changes requested)
- Reviewed: d15f44e6a, base 40f11780d; tracker diff empty; touches inside. The naming rule in `collect.ts` holds: 15 more kinds of declaration (abstract, derived, statics, tagged union variant, tagged error, service, schema class, cyclic pair, inherited field, non-positive, mapped types, ...) give the rows and diagnostics of a plain `export`.
- Findings:
  - [ ] **F1, the package suite is red.** `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 1, 1 failed, 10070 passed: `lower-panic.test.ts` > "every contained read and certain wrap of the swept files is reached by the fixtures" names the new read `src/types/structural.ts:562` (`primaryDeclaration` in `declaredInterfaceName`). It fails alone too, so it is no flake. Add a swept fixture declaration that reaches the read: an `export default interface` with a call signature in another module than its use, as `NumFn` of `fixtures/panic-packages/rest` is. No `UNREACHED` entry: the read is reachable. Amend `touches` for the fixture.
  - [ ] **F2, two rows of the new test fail on the current `main`** (measured on a throwaway merge with `main`, which has T-P6-142): "two default exports are one symbol" (`C` is `TSL-E121`, not `TSL-E107`, and the row of `C.constructor` changes) and "a class merged with such an interface is refused with it". `mergesWithOwnFile` in `packages/front/src/types/classes.ts` (new on `main`) finds the merged interface by its identifier, so `export default interface J` beside `export default class C` reads as an augmentation from elsewhere. Still a refusal, with a wrong cause. Rebase, and make that function see two default exports as one symbol, with the rule of `cacheNames` in one place; amend `touches` by `classes.ts`.
  - [ ] **F3, a generic default interface keeps the defect** (instruction 2; the entry above records only the plain one). `export default interface D<T> { readonly v: T }` with `(x: D<number>)` declares the record `t:src/a.ts#default__num`; a plain `export` declares `t:src/a.ts#D__num`, as the comment of `genericInstanceId` promises. The `TSL-E118` message of a recursive one says "the generic default of another module". Cause: `genericInterfaceInstance` in `structural.ts` (in `touches`) takes `symbolName(symbol)`. Naming it by `declaration.name.text` made both parity probes pass. Add parity rows for a generic interface and a recursive generic one.
  - [ ] **F4, small:** the `TSL-E218` text "it depends on `default`" (`literal-range.ts`, left open above) is the same defect. Fix it here if `touches` can take the file, or file it (§6 step 5).
- Not a finding: `interface F extends D` in the importing module lists its fields in another order with `import D from` than with `import { D } from`. The order is the checker's and follows the import form (`import { default as D }` gives the order of the named import).
- Acceptance re-run:
  - `npx vitest run packages/front/test/named-default-export-class.test.ts packages/front/test/refused-class-record-row.test.ts` → exit 0, 39 passed (on this base; F2 on `main`)
  - `npx vitest run packages/front` → exit 1 (F1), so its box stays open
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-148`, `gen-tsir-goldens --check` → exit 0 each
- Mutations (7, 6 killed): `DefaultKeyword` read as `ExportKeyword`; every declaration also under `default`; the published refusal under the identifier only; the interface merge keys by identifier only; `every` for `some` in the merge test; the guard of `declaredInterfaceName` inverted → killed. The file dropped from the merge key survives: every caller in `src` collects one file at a time, so it is equivalent there, and the file part is older than this task.
- Deviation 1 (the edit made before the amendment): accepted. The amendment was on `main` before the first commit of the branch.
- Baseline-only: not applicable. Not merged; no rebase and no pre-merge gate, because the review ends at a finding (§9 step 2).
- Next: the implementer closes F1 to F4 on the rebased branch and runs the `lower-panic*.test.ts` files before the handoff.

### 2026-12-25T00:14Z · wf149-impl-T-P6-148 · in-progress → review
- Did: the four findings, on the branch rebased onto `main` `0781c75c3` (it has T-P6-142 and T-P6-147).
  - **F1.** `fixtures/panic-packages/rest` has `export default interface DefaultFn` with one call signature, and `applyDefaultFn` uses it from the other module (refused `TSL-E230`, as `applyNumFn`): the read in `declaredInterfaceName` is reached. The sweep list gains the pair `panic-packages/rest: primaryDeclaration`. No `UNREACHED` entry.
  - **F2.** The rule is in one place, `packages/front/src/types/naming.ts`: `declarationNames` (was `cacheNames` in `collect.ts`) and `declaredName`. `mergesWithOwnFile` in `classes.ts` compares by `declarationNames`, so two default exports are one symbol.
  - **F2, one case more.** A class without a name (`export default class { … }`) beside `export default interface J` is that symbol too. `class D extends B` in another module was extracted without the member of J; it is now refused `TSL-E121` like one that extends a named merged class.
  - **F3.** `genericInterfaceInstance` names the generic with `declaredName`: `D<number>` declares `t:<file>#D__num`, and the `TSL-E118` messages say `D`. Three parity rows (generic, recursive, never closing) and a row that states the id and the message.
  - **F4.** Fixed here: the `TSL-E218` text names the carrier with `declaredName`. A default export without an identifier (`export default 1e999`) is still called `default`.
- Acceptance:
  - `npx vitest run packages/front/test/named-default-export-class.test.ts tests/vitest-projects.test.ts` → exit 0, 31 passed (24 of them the new file)
  - mutants → 13 of 13 killed (Probes)
  - `npx vitest run packages/front` → not run: the reviewer's (§9.2)
  - `pnpm check` exits 0 → deferred to the sentinel (§9.2)
  - 29 files of `packages/front/test` (every `lower-panic*`, class-*, merged-class-*, augmented-class, imported-class-types, own-nested-class-types, *generic*, numeric-literal-range, callable-object-types, types, alias-chains, instance-id*, recursive*, adapter-effect, ...) with `tests/vitest-projects.test.ts` and `tests/mutation-scope.test.ts`, on the rebased tree → exit 0, 31 files, 977 passed
  - `pnpm typecheck:packages` → exit 0 (its first run was red on the type of a test row; fixed in the last commit, which changes only that test); `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-148` → exit 0
  - `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check` → exit 0 each
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>` for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 82-lean-seam, 88-census-generality-fresh → exit 0 each
- Tree: 070c5f11b7a910c526c7af40c063a6d8f3ad98a5 (commit 62213caa7, before this handoff); base 0781c75c3
- Baseline-only: not applicable (no full check, §9.2)
- Probes (hand-applied, before the rebase onto `0781c75c3`, which brought no change to the mutated lines; mutation → a row that fails):
  - `mergesWithOwnFile`: by identifier only → "two default exports are one symbol"; always true → "the merged base of a base" (augmented-class); any statement for an interface → "an optional field" (augmented-class)
  - `declarationNames`: no `default` → "has the record of its name"; always `default` → numeric-literal-range; nothing for a class without a name → "a class that extends a merged default export (`export default class`)"; `default` alone → parity, "a class whose field does not map"
  - `declaredName`: the symbol's name → "has the record of its name"; no fallback → "names it by its identifier, and by `default` when it has none"
  - the symbol's name at one site: generic interface → parity, "a generic interface"; callable interface → parity, "an interface with a call signature"; `TSL-E218` carrier → parity, "an interface that spells an infinite literal"; collection → "has the record of its name"
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this entry; `git log main..tsl/T-P6-148-named-default-export-class`
- Deviations: 1. `touches` +`types/classes.ts`, +`types/naming.ts`, +`literal-range.ts`, +the two files of `fixtures/panic-packages/rest`, +`test/support/lower-panic-sweep.ts`, by plan commit 7896d46ce before the first edit. With `structural.ts` that is 4 `src` files added: `estimate miss`.
- Open: `isMergedClass` in `packages/front/src/lower/module.ts` still compares identifiers. It is right there: two default exports of different names have the record of the interface under the interface's id, so the class has none and its row must stay refused `TSL-E107`.
- Next: the reviewer runs the whole `packages/front` suite.

### 2026-12-25T00:30Z · wf149-rev-T-P6-148 · review → done (approved, §9.2)
- Reviewed: 9ac42a0e1, the branch rebased onto `main` 7056969c3; tracker diff empty; every path inside the `touches` on `main`.
- Findings of the first review: F1 to F4 are closed.
  - F1: the suite is green, and without `applyDefaultFn` in the fixture the sweep test names `structural.ts:561` again.
  - F2: one rule (`declarationNames`, `declaredName`) in `types/naming.ts`, used by `collect.ts`, `classes.ts`, `structural.ts` and `literal-range.ts`.
  - F3, F4: killed by the mutants below.
- Acceptance:
  - `npx vitest run packages/front/test/named-default-export-class.test.ts` with refused-class-record-row, augmented-class and numeric-literal-range → exit 0, 93 passed
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 225 files, 10128 passed; record 9d77dea11bf7bef3, run by the reviewer
  - `pnpm check` exits 0 → deferred to the sentinel (§9.2)
- Pre-merge gate on the rebased tree, exit 0 each:
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-148`; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` with `--check`
  - check-steps 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 88-census-generality-fresh
  - the ten static steps of §9.2 rule 3 → exit 3, its pass
  - the 8 extra files of the wave prompt (vitest-projects, spread-calls, mutation-scope, adapter boundary, version, form-migration, sourcemap, adapter-effect) → 312 passed
- Mutations (15, 13 killed):
  - `collect.ts`: the merge test on the first key only (set-aside interface, gathered interface, the set of set-aside interfaces), the refusal under the first or the last name only, the symbol guard inverted → killed
  - `classes.ts`: `every` for `some`, always false → killed. `naming.ts`: `ExportKeyword` for `DefaultKeyword` → killed
  - `structural.ts`: the guard of `declaredInterfaceName` inverted, the generic named by its symbol → killed. `literal-range.ts`: no declaration given to `declaredName` → killed. The fixture use removed → killed
  - Survivor, the id under the last name only: equivalent. Every reader of `ids` asks with the name of a symbol, `default` here; the probes below gave the same output under it.
  - Survivor, no `typeof` test in `identifierOf`: equivalent. A `name` node has a string `text` or none.
- Probes (throwaway):
  - 6 modules with `export default` against a plain `export`, with the whole program compared without spans: methods, getters, statics, `new` and a derived class in another module; arrays, `Map`, `extends`, `Readonly`; a discriminated union; nested generics; an abstract class; a generic class → equal
  - 12 pairs of a default export of the module and a default export it imports (class, interface, generic interface; admitted and refused) → equal to the named form, so the shared name `default` mixes no two modules
  - `export default C` after the declaration, for a class and an interface → `t:<file>#C`. `export default class C` beside a plain `interface C` is ill-typed (TS2652)
- Deviations: 1. The `touches` amendment (4 `src` files, `estimate miss`): accepted, on `main` before the edits. 2. `isMergedClass` keeps the identifier: accepted, the row of such a class is refused with its record, as the test states.
- Baseline-only: not applicable (no full check, §9.2)
- Regenerated artifacts: unchanged (R4: the generators' `--check` above). Flakes: none.
