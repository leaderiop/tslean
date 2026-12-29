---
id: T-P6-576
title: "A union cast to a part of itself is refused, although a type predicate that claims the same is checked and accepted"
phase: P6
lane: translate
status: in-progress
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
- [ ] Both forms, true and false claims, as values and inside a field, a list, a map, an option and a tuple, are rows with Node and Lean.
- [ ] The generated comparison of T-P6-572 has no false result and no true claim that fails; its new numbers stand in the handoff.
- [ ] Each changed recording, golden and corpus file has a cause.
- [ ] Hand-applied mutants of each new branch are killed.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

### 2026-12-29T02:09Z · obj-O7 · todo → in-progress
- Branch `tsl/T-P6-576-union-casts`, worktree /home/yopu/Project/Perso/tsl-O7-576; it was begun on the branch of T-P6-572 and moves onto main now that this is there.
