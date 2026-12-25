---
id: T-P6-155
title: "An element read out of a `void[]` tests as present: `ys[0] === undefined` is false in Lean and true in Node"
phase: P6
lane: translate
status: done
owner: wf151-impl-T-P6-155
claimed_at: 2026-12-25T00:10Z
size: S
priority: critical-path
depends_on: [T-P6-138]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/void-element-reads.test.ts"
  - "packages/translate/test/fixtures/void-element-reads/**"
  - "packages/translate/test/void-discards-option-void.test.ts"
  - "packages/translate/test/callee-option-unwrap.test.ts"
  - "fixtures/README.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-384
---

# T-P6-155 — a `void` element and the absent one are one value

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf146-rev-T-P6-138`.

## Goal
A value of type `void | undefined` read by the program has one absent value, or the read is refused with a located code. No wrong value.

## Why
Silent wrong values, extracted and emitted with no refusal, accepted by Lean. They do not depend on T-P6-138, whose diff leaves this emission unchanged:

```ts
export function voids(ys: void[]): number { const xs = [...ys]; const x = xs.pop(); return x === undefined ? xs.length : 9 }
export function voidIdx(ys: void[]): number { const x = ys[0]; return x === undefined ? 1 : 9 }
export function voidFind(ys: void[]): number { const x = ys.find((y) => y === undefined); return x === undefined ? 1 : 9 }
```

On `[undefined]` Node gives `0`, `1`, `1`; the emitted Lean gives `9`, `9`, `9`. The elements are `List Unit`, the read has the TSIR type option of `void` (`Option Unit`), and an element `some ()` is not `isNone`. Over `undefined[]` the type of the read is `undefined` and the value agrees with Node.

## Read first
- `mapType` in `packages/front/src/types/map-type.ts` (`void`), `joinTaken` in `packages/translate/src/expr.ts` (T-P6-138), T-FLOW-28 (`void | undefined` into `void`), T-BLT-15 (no nested option)

## Instructions
1. Record the wrong values red through the real compiler: `pop`, an index, `find`, `at`, a `Map` value, and the result of `cb?.()` for a `void` callback compared with `undefined`.
2. Prefer the one place where the type is made (a `void` beside `undefined` is one absent value) to a rule for each read; if that costs the accepted `cb?.()` shapes of T-FLOW-28, refuse the observation of the value instead.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/void-element-reads.test.ts` → exit 0: Node against the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- `void | T` for another `T` (refused, `TSL-E103`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T00:26Z · wf151-impl-T-P6-155 · in-progress → review
- Did: the type is fixed where it is made (instruction 2). `mapUnion` (`packages/front/src/types/map-type.ts`) maps `void | undefined` to `undef`, never to an option of `void`. The same line covers `T | undefined` with `T` bound to `void` or to `undefined`: over `undefined[]`, `xs[0] === undefined` in a generic body had the same wrong value. The translator already reads a value of type `undef` as `undefined`, so no read needed a rule and no `cb?.()` shape of T-FLOW-28 is refused. EL-COMP-005 §4 states it (revision 1.41, CCR-EL-384). New test, fixture, `fixtures/README.md` row, `SPAWNING_TESTS` entry.
- Red first: with `map-type.ts` of `main`, 37 of the 85 rows of the new test fail in the real Lean compiler (`did not evaluate to true`). `cb?.()` agreed with Node before the change too; its rows are regression guards.
- Acceptance:
  - `npx vitest run packages/translate/test/void-element-reads.test.ts` → exit 0, 5 passed (85 rows, Node against the real Lean compiler, throws included)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, no file changed
  - mutants: 6 of 6 killed (Probes)
  - `pnpm check` → not run, deferred to the sentinel (§9.2)
- Cheap gates, each exit 0: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-155`; `scripts/gen-tsir-goldens.mjs --check`; `scripts/gen-loop-examples.mjs --check`; `spec/scripts/check-{registries,links,ccr}.mjs`; `npx vitest run tests/vitest-projects.test.ts`. The ten static steps of §9.2 rule 3 → exit 3, their pass. Steps `71-census-freshness`, `71-tsir-determinism`, `73-assumptions`, `88-census-generality-fresh` → exit 0.
- Affected tests: `void-discards-option-void`, `null-undef`, `nested-option`, `convert`, `mutation-convert`, `taken-nilable-elements` (translate), and `destructuring-defaults` with every front test that names the mapper → exit 0, 20 files, 622 passed.
- Tree: b0bb52312aa9450aa653583f909689cd30a82468 before this entry; base b6324eced
- Baseline-only: not measured (no package suite and no full check by the implementer, §9.2)
- Probes (mutation → failing tests of `void-element-reads.test.ts`): rule removed → 4; `void` half removed → 4; `undef` half removed → 2 (rows, no option in the TSIR); `none === "undef"` removed → 1 (stays refused); `none === "null"` instead → 4; returns `void` instead of `undef` → 1 (rows). No survivor.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations:
  1. `packages/translate/test/void-discards-option-void.test.ts` (touches amended on `main`) asserted the text of the discarded option. It now asserts that the callee runs and the value is `()`; the refused detail reads `undef → num`. One hand-altered row is gone: the body at a declared `number | undefined` is now emitted as `none`, which is the value. Its Node rows are unchanged and pass. The converter's rule for an option of `void` stays, with its rows in `convert.test.ts`; the mapper no longer makes that type.
  2. `at` and `Map#get` over `void` are checked on the emitted text, not by a `#guard`: the model takes them by name, so nothing evaluates. For `Map#get` this is new. It was modelled, with the wrong value, and is now an external, as it is over `Map<string, undefined>`. The comparison is right, but such a function is no longer computed in Lean.
- Open: none filed. A callback that returns a number where `void` is expected (`after(() => n)`) is refused `TSL-E512`, so the value of a `void` is `undefined` there.
- Next: the reviewer runs the front and translate suites (§9.2 rule 3).

### 2026-12-25T01:41Z · wf151-rev-T-P6-155 · review → in-progress (changes requested)
- Verdict: the rule in `mapUnion` is right and stays. On the present `main` the task's own test fails, because T-P6-134 (merged during this review) gave `find` a narrowing step that does not know an element which is itself `undefined`.
- Findings:
  - [x] **F1.** `elementNarrowing` (`packages/translate/src/expr.ts`, the branch `held.k === "option"` with `isNilType(kept)`) emits `match found with | none => pure () | _ => failModel`. Over a `void[]` or an `undefined[]` the row returns `some ()` for a found element, so a program that Node completes fails the model: `found([undefined])`, `found([undefined, undefined])`, `callbackRuns([undefined], 1)`. No wrong value, but the value is lost. On `main` without this branch `undefined[]` fails the same way, so no test there shows it. An option of `undefined` whose payload is `undef` or `void` holds only `undefined`, so each value narrows to `()`. Tried here, not committed: before the `isNilType(kept)` line, when `kept` is `undef`, `held.none` is `undef` and the payload resolves to `undef` or `void`, return `() => "pure ()"`; all 5 tests then pass. Take the hub share of `expr.ts` on `main` first (T-P6-164 holds the other one).
  - [x] **F2.** Add the row `foundUndef(ys: undefined[])` (`ys.find((y) => y === undefined)`): it fails on `main` and pins the `undef` half of F1. Show that removing each half of the new condition fails a row.
- Done by the reviewer on this branch (rebased onto b1c3519a5):
  - Rows `optionalField` (an optional field whose alias admits `undefined`), `chainedField` and `genericField`: each shape gave the wrong value without the rule.
  - `packages/translate/test/callee-option-unwrap.test.ts` (touches amended on `main`) pinned `(none : (Option Unit))` for `cb?.()`. The implementer had not run it; the translate suite found it. It now asserts `()` in the absent arm and the callback's own value in the present one. Its Node rows are unchanged and pass.
  - `fixtures/README.md`: the row lacked its state column.
- Not recorded by the implementer: an omitted `x?: void` argument was accepted and is now refused `TSL-E500`, as `x?: undefined` always was. Loud; filed as T-P6-165.
- Mutants of the rule, 7 of 7 killed by `void-element-reads.test.ts`: rule removed; `void` half removed; `undef` half removed; no test of `none`; `none !== "null"`; returns `null`; returns `some`.
- Probes: about 85 further functions in Node and in Lean, with and without the rule (fields, tuples, generics, function types, aliases, `?.`, `switch`, spread, rest): no wrong value with the rule. Those with no emission or no interpretation (externals) are not evidence.
- Gates before T-P6-134 landed: `packages/front` suite → exit 0, 225 files, 10128 passed; `packages/translate` suite → 1 failure, the stale assertion above, since corrected; the static steps, 53, 71 (both), 72, 73, 74 and 88 → exit 3, their pass; the `spec` scripts, `--touches-diff` → exit 0; the §9.2 list → 312 passed.
- After it: `packages/translate` suite during the rebase → 2 failures, F1 and the assertion not yet replayed. **The next review repeats the pre-merge gate on the final tree.**
- Hub: not held by this task yet. Regenerated artifacts: unchanged.

### 2026-12-25T02:00Z · wf151-impl-T-P6-155 · in-progress → review
- Did, F1: `predicateNarrowing` (`packages/translate/src/expr.ts`) returns the step `pure ()` for a `find` whose element type resolves to `undef` or `void`: the element found and none found are one value. The callback still runs first, by the row, and its throw is kept (`callbackRuns`). `touches` amended on `main` before the edit (bbc182990, hub `translate/src/expr.ts` shared 2/2 with T-P6-164; T-P6-161 had released its share).
- Did, F2: row `foundUndef(ys: undefined[])`. Three more rows, because the same defect reached them: `foundChained` and `foundChainedUndef` (`ys?.find(...)`, the other call site of the step) and `foundDiscarded` (a `find` as a statement failed the model too).
- Red first: with F2's row and without the fix, 5 rows fail in the real Lean compiler: `found` and `foundUndef` on `[undefined]` and `[undefined, undefined]`, `callbackRuns([undefined], 1)`. Without the fix the three further functions fail on the same two arrays.
- Mutants (mutation → failing rows of `void-element-reads.test.ts`), 4 of 4 killed, applied before the last rebase, which did not change `expr.ts`: `undef` half removed → `foundUndef`; `void` half removed → `found`, `callbackRuns`; the line removed → both sets; `NARROW_FAIL` instead of `pure ()` → the row test and the control. The first two and the last ran before the three further rows were added.
- Acceptance, on the tree rebased onto e0315dfcc:
  - `npx vitest run packages/translate/test/void-element-reads.test.ts` → exit 0, 5 passed (in the run below)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, no file changed
  - `pnpm check` → not run, deferred to the sentinel (§9.2)
- Affected tests: `npx vitest run tests/vitest-projects.test.ts` with `void-element-reads`, `nil-container-local`, `narrowing-filters`, `recursive`, `conversion-point-guard`, `facade`, `mutation-expr-s06`, `callee-option-unwrap`, `void-discards-option-void`, `nested-option`, `taken-nilable-elements`, `null-undef`, `convert` (translate) → exit 0, 14 files, 291 passed.
- Cheap gates, each exit 0: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-155`; `gen-tsir-goldens.mjs --check`; `gen-loop-examples.mjs --check`; `spec/scripts/check-{registries,links,ccr}.mjs`; steps `74-corpus-lean`, `88-census-generality-fresh`, `71-census-freshness`. The ten static steps of §9.2 rule 3 → exit 3, their pass.
- Hub `packages/translate/src/expr.ts`: clean (`git merge-tree` with tsl/T-P6-164-narrowed-to-some-variants at cc1db4c74; the one conflict is the append-only `fixtures/README.md`).
- Rebase: T-P6-163 had appended to `fixtures/README.md` and `SPAWNING_TESTS`; both entries kept in both files.
- Tree: 848b6251708f4de3d6501bd6db49e7e5301c2c8e before this entry
- Baseline-only: not measured (no package suite and no full check by the implementer, §9.2)
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: F1 is fixed one level above the place the reviewer tried. There the condition also needs the tests of `kept` and `held.none`, which no row can kill; here the element type alone decides.
- Open: none.
- Next: the reviewer runs the front and translate suites on the final tree (§9.2 rule 3).

### 2026-12-25T02:35Z · wf151-rev-T-P6-155 · review → done
- Verdict: approved. F1 and F2 are closed. `full-check: deferred to the sentinel (§9.2)`.
- Diff: inside `touches` on `main`, no tracker edited. The deviation is right: with an element of type `undef` or `void` the result can only be `undefined`, so the element type alone decides, and the callback has already run.
- Acceptance, re-run here: `TSL_LEAN_PROBE_CACHE=off npx vitest run packages/translate/test/void-element-reads.test.ts` → exit 0, 5 passed, with the Lean compiler really run; `gen-corpus-lean.mjs --check` → exit 0, no file changed.
- Mutants, 9 run, 8 killed (probe cache off). `predicateNarrowing`: `undef` half, `void` half, whole line → the row test; an option element taken too → `narrowing-filters.test.ts`. `mapUnion`: `void` half, `undef` half, whole rule, `none !== "null"` → 4, 2, 4 and 1 tests. Survivor: the element type not resolved. It is equivalent on every program the front end extracts, because it inlines aliases and never emits an alias declaration; the call stays for the convention of the file.
- Probes: 23 further functions, 67 rows over `undefined[]`, `void[]` and one mixed array, in Node and in Lean (`find` with an index, by a written predicate, over an alias, through `o?.ys.find`, as a statement, in a generic body, returned as `void` and as `number | undefined`, with a throwing callback; `filter`): every row that evaluates agrees with Node. Not evidence: `findLast` and a `find` whose callback has no parameter are externals; `find(...) ?? 7` over `undefined[]` has no emission; `null[]` with `find` is refused `TSL-E103`.
- Rebase: twice; the second time over T-P6-161, T-P6-164 and T-TRK-57. One conflict, the append-only `fixtures/README.md`: all entries kept. Hub `packages/translate/src/expr.ts`: merged with no conflict (T-P6-161 and T-P6-164 are on `main`). The reference run of T-P6-161 gives `undefined` for the same call.
- Pre-merge gate on the rebased tree 1fdfb8ff79d387a8b062fd737275f4fdebac7090:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 258 files, 3945 passed
  - the same for `packages/front` → exit 0, 225 files, 10128 passed, on the tree before the second rebase; the commits since then touch no file of `packages/front`, and its tests that name the translator (`field-callee`, `adapter-effect`) were run again → exit 0
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-155`, `gen-{tsir-goldens,corpus-lean,loop-examples} --check`, `spec/scripts/check-{registries,links,ccr}` → exit 0
  - the ten static steps of §9.2 rule 3 → exit 3, their pass; steps 71-census-freshness, 74 and 88 → exit 0; steps 53, 71-tsir-determinism, 72 and 73 → exit 0 before the second rebase
  - the §9.2 test list with `walk-guard` → exit 0, 325 passed
- baseline-only: no (no failure in the gate). Flakes: none. Regenerated artifacts (R4): none listed, none changed.
