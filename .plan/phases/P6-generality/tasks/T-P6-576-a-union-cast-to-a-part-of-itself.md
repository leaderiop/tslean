---
id: T-P6-576
title: "A union cast to a part of itself is refused, although a type predicate that claims the same is checked and accepted"
phase: P6
lane: translate
status: done
owner: obj-O7
claimed_at: 2026-12-29
size: M
priority: normal
depends_on: [T-P6-572]
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/expr/landing.ts"
  - "packages/translate/src/expr/narrowing.ts"
  - "packages/translate/src/expr/type-relations.ts"
  - "packages/translate/src/expr/element-narrowing.ts"
  - "packages/translate/test/contradicting-constants.test.ts"
  - "packages/translate/test/fixtures/contradicting-constants/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/009-discriminated-unions.md"
  - "packages/translate/test/unsound-programs.test.ts"
  - "packages/translate/test/recorded-tsir.test.ts"
  - "packages/translate/test/support/recorded-program.ts"
  - "packages/translate/test/support/recorded-tsir.ts"
  - "packages/translate/test/support/node-recorded.d.ts"
  - "packages/translate/src/expr/emit.ts"
  - "packages/translate/src/model-run/claims.ts"
  - "packages/translate/test/support/union-answers.ts"
  - "packages/translate/test/variant-cast.test.ts"
  - "packages/translate/test/fixtures/variant-cast/**"
  - "packages/translate/test/narrowing-filters.test.ts"
  - "packages/translate/test/fixtures/narrowing-filters/**"
  - "packages/translate/test/narrowed-to-some-variants.test.ts"
  - "packages/translate/test/fixtures/narrowed-to-some-variants/**"
  - "packages/translate/test/tested-claimed-nil.test.ts"
  - "packages/translate/test/fixtures/tested-claimed-nil/**"
  - "packages/translate/test/field-added-by-predicate.test.ts"
  - "packages/translate/test/fixtures/field-added-by-predicate/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-576.md"
  - "fixtures/README.md"
  - ".reports/tsl/drt/mutation.json"
kpis: [TSL-C3]
adrs: []
evidence: []
---

# T-P6-576 — A union cast to a part of itself

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7 on the coordinator's order (objective O5): the true claims among the refused programs of T-P6-572.

## Goal
A cast whose claim can be checked on the value is accepted, and the model fails where the claim is false.

## Why
```ts
type Shape = Circle | Square | Line   // told apart by `kind`
type Flat = Circle | Square
const narrow = (s: Shape): number => area(s as Flat)             // TSL-E512, while `isFlat(s) ? area(s) : 0` is accepted
const some = (e: { type: "add"; level: "info" | "warn" } | { type: "del"; level: "info" }): string =>
  (e as { type: "add"; level: "info" } | { type: "del"; level: "info" }).level   // TSL-E500: a wider property claimed to be a constant
```
Measured on 829717e13. The first form is refused as a value, in a field, a list, an option and with `Exclude<Shape, …>`. The second is refused for `string` as for `"info" | "warn"`. A cast to a wider union and `as const` objects are accepted and right. In the 12 generated pairs of T-P6-572, 247 of the 457 refused functions make a true claim: 57 where the target is a part of the source, 190 where a member differs.

## Instructions
1. The first form takes the step that a predicate takes (`variantsNarrowing`), under the assumption of the cast, also inside containers. `landingClaims` asks today for a conversion that exists without the claim.
2. The second form checks the property of the value against the constant claimed, as `tagCheck` does for a record.
3. A cast of a function type stays refused: nothing checks it.
4. `takenOut` in `claimsTagOf` (`expr/type-relations.ts`) takes a target that is no tagged union for one variant taken out, which the projection of `convert.ts` checks. A union of kinds with a tagged union in it would pass there with only one member that fits. The front end refuses every such type today (TSL-E103, TSL-E117; found at the review of T-P6-572). Write that into the comment of `takenOut`, and into the refusal that would have to go before such unions are admitted.
5. A test is green when the recording it reads lacks one of the source files (seen when T-P6-572 moved: the old recording of `unsound-programs` stood under the name of the new one, and only `record-tsir.mjs --check` was red). `unsound-programs.test.ts` runs the front end itself and was not concerned; `name-capture.test.ts` reads that recording. So the reader of all recordings refuses one that has no module for a file that the tsconfig selects. A recording made before a file was edited, with all files there, is still found only by the tests that make every recording again.

## Acceptance criteria
- [x] Both forms, true and false claims, as values and inside a field, a list, a map, an option and a tuple, are rows with Node and Lean.
- [x] The generated comparison of T-P6-572 has no false result and no true claim that fails; its new numbers stand in the handoff.
- [x] Each changed recording, golden and corpus file has a cause.
- [x] Hand-applied mutants of each new branch are killed.
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

### 2026-12-29T02:09Z · obj-O7 · todo → in-progress
- Branch `tsl/T-P6-576-union-casts`, worktree /home/yopu/Project/Perso/tsl-O7-576; it was begun on the branch of T-P6-572 and moves onto main now that this is there.

### 2026-12-29T02:22Z · obj-O7 · in-progress → review
- Branch `tsl/T-P6-576-on-main`, head ce46b15fe, on 54852dab4; worktree /home/yopu/Project/Perso/tsl-O7-572. `git range-diff` says it is commit for commit the branch `tsl/T-P6-576-union-casts` (66e3b5283, on 8cbfb55dc), where the long runs below were made.
- **What it does.** Where a cast has no conversion, it takes the step that a type predicate with the same claim takes (`castNarrowing` in `expr/landing.ts`). It is asked only after the conversion was refused, so an accepted program keeps its text. New steps in `expr/element-narrowing.ts`: from a union to one whose variants claim more of a property (or to one such variant), and from a record to the one variant that it can be.
- **More than the title says.** The same step now also accepts casts of other kinds that a predicate could already claim: `(string | number)[]` as `number[]`, a map or a tuple of those, `x as null`, an optional property claimed present. And a `filter` by a predicate that claims a constant of a wider property is accepted. All are rows.
- **Constants** (`model-run/claims.ts`): the run that judges a constant looked only at the constants of a variant. With the new casts, a `null` or an absent property under a false claim gave Lean text that does not build. It now judges the properties of the variant, and one that the value lacks. Before this task such a cast was refused.
- **Rows**: `fixtures/contradicting-constants/casts.ts`, each with Node and Lean: a true claim gives Node's value; a false one fails in the model, or, in a constant, is refused. One false claim, `optND`, gives Node's own text: an optional property of a literal type is held as its text.
- **Generated**: the 12 pairs of the test, 1,122 functions: 607 as Node, 226 fail in the model, 289 refused (before 507, 158, 457). 60 other pairs (seed 576), 5,648 functions: 2,382, 1,020, 2,246. No false result and no true claim that fails in either.
- **Still refused**: a cast of a function; a variant that could be two of the target (`splitE`, `levelsE`: true claims); a variant that lacks a property; a value read after a predicate of its own as `if (p(x)) … x` where a variant claims a constant of a wider property (`someVariants`, `TSL-E500`): that one is a predicate, not a cast, and has no task.
- **Other programs**: `compare-outputs` against 8cbfb55dc: 7 of 710 changed. Read function by function: only functions that were refused are now emitted, and the numbers of local names behind them move. Five tests listed such functions as refused; the functions moved to `casts.ts` or are compared where they stand.
- **Step 4**: the comment stands at `takenOut`. The refusals TSL-E103 and TSL-E117 are in the front end, whose files this task does not touch, so nothing is written there.
- **Step 5** (272d0117e): the reader refuses a recording without a module for a file that the tsconfig selects; 0 false alarms over 417 recordings; the old recording of `unsound-programs` makes `name-capture.test.ts` red.
- **Checks**: on 66e3b5283 the whole suite of packages/translate, 404 files, 5,436 tests. On ce46b15fe: types, 300 tests in the 10 files nearest to the change, `record-tsir --check`, `source-readers`, `guards`, `static-steps`, `source-rows`. Eleven mutants by hand are killed; five of them were run before the last changes of the code. Not run: `pnpm check`, the suites of front, cli and drt.

### 2026-12-29T03:17Z · obj-O1-rev-262 · review → done
- **Approved** on `tsl/T-P6-576-reviewed`: the branch of the handoff (ce46b15fe), rebased onto main, with one commit of mine. All changes of source, spec and tests read.
- **Own programs in Node and Lean**, by hand: no false value, and no true claim that fails. Dropped properties and writes through a cast are refused by the front end. 30 generated pairs with another seed (86421), 3,022 functions: 1,434 as Node, 799 fail in the model, 789 refused, no fault.
- **Five mutants of mine** on ce46b15fe against `contradicting-constants.test.ts`. Four are killed: a property that the value lacks is not judged; only the constants of a variant are judged; two variants of the source go to one of the target; a constant under a cast is not judged.
- **The fifth survived**: a record that can be two variants of the target took the first one. A true claim about the second then fails in the model, where Node gives `"del"`. The code refuses such a cast, as it should; no row said so. I added `apartE` in `casts.ts`: green on the code, red with the mutant. Somebody else has to read this commit.
- **Limit that stays**: such a cast is refused although its claim is true, as `splitE` and `levelsE` are.
- **Run**: `contradicting-constants.test.ts`, 5 passed, and the types, on ce46b15fe with the new row; after the rebase nothing. The gate is the coordinator's.

### 2026-12-29T03:35Z · obj-O7 · the reviewer's test row confirmed, on the stack of gate B
- Did: read b5d74e035 (one test row, a record that can be two variants of the target); it says what the code is meant to do. On the stack two commits differ from the reviewed ones, in recordings and in the revision line of EL-COMP-018 (1.21 and 1.22 stand before 1.23); no code differs.
- Regenerated artifacts: five recordings, made again on the joined tree; the order of types and members only (T-P6-529).
- Next: the gate.
