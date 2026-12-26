---
id: T-P6-362
title: "Split `translate/src/model-run.ts` (2,724 lines, class `Run` 1,123) into modules, without changing one result"
phase: P6
lane: translate
status: done
owner: wf198-impl-T-P6-362
claimed_at: 2026-12-26T18:10Z
size: L
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/model-run/calls.ts"
  - "packages/translate/src/model-run/claims.ts"
  - "packages/translate/src/model-run/costs.ts"
  - "packages/translate/src/model-run/counters.ts"
  - "packages/translate/src/model-run/emission.ts"
  - "packages/translate/src/model-run/evaluation.ts"
  - "packages/translate/src/model-run/expr/array.ts"
  - "packages/translate/src/model-run/expr/assume-cast.ts"
  - "packages/translate/src/model-run/expr/branches.ts"
  - "packages/translate/src/model-run/expr/call.ts"
  - "packages/translate/src/model-run/expr/cond.ts"
  - "packages/translate/src/model-run/expr/eq.ts"
  - "packages/translate/src/model-run/expr/field.ts"
  - "packages/translate/src/model-run/expr/index-read.ts"
  - "packages/translate/src/model-run/expr/lambda.ts"
  - "packages/translate/src/model-run/expr/lib-call.ts"
  - "packages/translate/src/model-run/expr/lib-const.ts"
  - "packages/translate/src/model-run/expr/lit.ts"
  - "packages/translate/src/model-run/expr/logic.ts"
  - "packages/translate/src/model-run/expr/not.ts"
  - "packages/translate/src/model-run/expr/num.ts"
  - "packages/translate/src/model-run/expr/object.ts"
  - "packages/translate/src/model-run/expr/plain-objects.ts"
  - "packages/translate/src/model-run/expr/rel.ts"
  - "packages/translate/src/model-run/expr/spread-merge.ts"
  - "packages/translate/src/model-run/expr/spread-update.ts"
  - "packages/translate/src/model-run/expr/str-concat.ts"
  - "packages/translate/src/model-run/expr/table.ts"
  - "packages/translate/src/model-run/expr/type-test.ts"
  - "packages/translate/src/model-run/expr/undecided.ts"
  - "packages/translate/src/model-run/expr/var.ts"
  - "packages/translate/src/model-run/library/arrays.ts"
  - "packages/translate/src/model-run/library/call.ts"
  - "packages/translate/src/model-run/library/globals.ts"
  - "packages/translate/src/model-run/library/keyed.ts"
  - "packages/translate/src/model-run/library/table.ts"
  - "packages/translate/src/model-run/library/texts.ts"
  - "packages/translate/src/model-run/number-text.ts"
  - "packages/translate/src/model-run/numbers.ts"
  - "packages/translate/src/model-run/places.ts"
  - "packages/translate/src/model-run/run.ts"
  - "packages/translate/src/model-run/statements.ts"
  - "packages/translate/src/model-run/stops.ts"
  - "packages/translate/src/model-run/values.ts"
  - "tests/translate-form-guard.test.ts"
  - "packages/translate/test/codec-block.test.ts"
  - "packages/translate/test/funs.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-362 — Split `translate/src/model-run.ts` (2,724 lines, class `Run` 1,123) into modules, without changing one result

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
The reference run of a constant is a small state object plus modules for statements, expressions, claims, containers and the cost counters.

## Why
24 of 24 tasks that changed this file changed the class `Run`.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. Write the move as a deterministic script in your scratchpad (statements to modules), not by hand. Prepare it before the claim and run it again on the newest `main` right after it, so that the file is held for a short time.
2. The old path stays as a thin entry with the same exported names, so no importer changes.
3. One instance of every cache and table. Shared helpers go to a leaf module; add no new import cycle.
4. Find every place that names the file: `rg -n "<file name>" scripts tests packages/*/test stryker*.json .plan/mutation-scope.json`. A new module inherits the mutation class of the file it came from (D-33).
5. Only moves and the smallest signature needed to pass the shared context. A bug you see is filed, not fixed here.
6. `evaluated` (about 260 lines) becomes a table by kind of expression, with the names used by the split of `expr.ts`.

## Acceptance criteria
- [x] Output is byte-identical: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` then `git diff --exit-code fixtures/golden` → exit 0, and the emitted Lean text of every translator fixture is the same before and after (compare a hash per fixture, made by one script on both trees)
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
- [x] `pnpm typecheck:packages` exits 0
- [x] Every guard test and script that names the old file by path covers every new module: put a forbidden line in one new module and see the guard fail
- [x] No new file above about 1,000 lines and no function above about 150
- [x] The handoff has a table: old function → new module, for every exported name and every case. The orchestrator re-points the open tasks with it
- [x] The cost counters (peak, work, text, unread) give the same numbers for every constant of the fixtures
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T22:11Z · wf198-impl-T-P6-362 · in-progress → review
- Did: `model-run.ts` (2,723 lines) is the entry (about 140 lines, the same exported names) and 44 modules under `model-run/`. The state of a run is `run.ts#Run` over `counters.ts#Counters`; `evaluated` is the table `expr/table.ts#FORMS`, one module for each kind, exhaustive by type. The entry gives a run what it evaluates by (`Evaluators`: the table, the call of a function, `holds`, and the three questions about conversions), so no module imports the entry, `model-run/` has no import cycle of its own (type imports counted), and `library/`, `numbers.ts`, `values.ts`, `counters.ts`, `run.ts` are outside the cycle of the translator. The modules that ask `expr.ts` something are inside it, as `model-run.ts` was: T-P6-372 cuts it, there is no second one.
- The move is a script (`split.py`, in the scratch directory of this agent); its output is byte for byte the commit. By hand: only the tests.
- Old → new:

  | New module | What it holds (`*`: exported by `model-run.ts` as before) |
  |---|---|
  | `model-run/costs.ts` | `WORK_BUDGET`*, `NODE_COST`*, `BIND_COST`*, `ELEMENT_COST`*, `NUMBER_KEY_COST`*, `TEXT_KEY_COST`*, `ENTRY_COST`*, `DIGIT_COST`*, `PARSE_COST`*, `ARGUMENT_COST`*, `SORT_NUMBER_COST`*, `SORT_TEXT_COST`*, `SORT_UNIT_COST`*, `SORT_PAIR_COST`*, `TERM_COST`*, `TERM_BIND_COST`*, `DEPTH_BUDGET`*, `FRAME_DEPTH`*, `BLOCK_DEPTH`*, `BUILD_DEPTH`*, `SETTLED`*, `Nesting`, `KEEP_DEPTH`*, `FIELD_DEPTH`*, `DEFER_DEPTH`*, `BRANCH_DEPTH`*, `TEST_DEPTH`*, `READ_DEPTH`*, `LENGTH_DEPTH`*, `INDEX_DEPTH`*, `SLICE_DEPTH`*, `ARGUMENT_DEPTH`*, `SEED_DEPTH`*, `KIND_DEPTH`*, `TEXT_LIMIT`*, `BYTE_COST`*, `KEY_COST`*, `TEXT_BUDGET`*, `reference`* |
  | `model-run/stops.ts` | `ModelError`, `REASON`, `Fail`, `Undecided`, `Blocked`, `fail` |
  | `model-run/numbers.ts` | `Num`*, `FRAC`, `NAN`, `PINF`, `NINF`, `int`, `MAX_SAFE`, `safeInt`, `numberOf`*, `showNum`, `flip`, `add`, `sub`, `mul`, `divInfinite`, `div`, `floorDiv`, `truncDiv`, `mod`, `pow`, `order`, `strictEq`, `sameValueZero`, `toJsString`, `rounding`, `sign`, `abs`, `extremum`, `toUint32` |
  | `model-run/number-text.ts` | `OVERFLOW_BOUND`, `POW2_1025`, `POW2_1074`, `POW2_1076`, `POW2_52`, `ofIntegralM`, `ofDecimalM`, `digitIn`, `digitsPrefix`, `splitSign`, `INFINITY_UNITS`, `infinityAt`, `unitsOf`, `decimalPrefix`, `parseFloatM`, `parseIntM`, `nonDecimalAll`, `stringToNumberM` |
  | `model-run/values.ts` | `Arr`, `Rec`, `SetV`, `MapV`, `Seeding`, `Big`, `Fn`, `Value`*, `Held`, `NOTHING`, `Cell`, `Scope`, `Frame`, `Completion`, `NORMAL`, `Thrown`, `isNum`, `isNil`, `isArr`, `isRec`, `isSet`, `isMap`, `isFn`, `arr`, `UNSEEDED`, `sharedPrefix`, `textsOf`, `truthy`, `structuralEq`, `strictEquals`, `keyEq`, `show`* |
  | `model-run/counters.ts` | `keyCost`, `Counters` |
  | `model-run/run.ts` | `Constants`, `Form` (new), `Forms` (new), `Evaluators` (new), `Run`, `at` |
  | `model-run/emission.ts` | `flowContexts`, `declarationFlows`, `flowsOf`, `questionScope`, `HeldTypes`, `Run.asked`, `Run.leanNames` → `namesOf`, `Run.leanTypeOf` |
  | `model-run/places.ts` | `Run.receiver`, `Run.tagOf`, `Run.tagHeld`, `Run.takesNil`, `Run.present`, `Run.stored` → `storedType` |
  | `model-run/claims.ts` | `EXTRACTS`, `Run.narrowed`, `Run.claims`, `Run.claimsNil`, `Run.claimsOn`, `Run.judged`, `Run.made`, `Run.extracted`, `Run.holds` |
  | `model-run/evaluation.ts` | `Run.ev`, `Run.value` → `unjudged`, `evaluated` (new), `Run.tagged` |
  | `model-run/statements.ts` | `labelledJumpFromNestedLoop`, `Run.block`, `Run.nested`, `Run.stmt`, `Run.assign` |
  | `model-run/calls.ts` | `THROWS`, `blockedBy`, `Run.constantValue`, `Run.functionValue`, `Run.call` → `callFunction` |
  | `model-run/library/call.ts` | `ReferenceCall`, `Answer`, `ReferenceRow`*, `row`, `Undecidable`*, `noReference` |
  | `model-run/library/arrays.ts` | `mapRow`, `filterRow`, `findRow`, `someRow`, `everyRow`, `reduceRow`, `spliced`, `sliceRow`, `arrayAtRow`, `searchNumber`, `merged`, `sortDefaultRow`, `sortCompareRow` |
  | `model-run/library/texts.ts` | `splitRow`, `stringAtRow`, `trimRow`, `stringifyRow` |
  | `model-run/library/keyed.ts` | `keyDepth`, `Seeds`, `setHasRow`, `setOfArrayRow`, `setCopyRow`, `mapGetRow`, `mapCopyRow`, `ownEntriesRow`, `arrayIndex`, `fromEntriesRow`, `mapOfEntriesRow`, `mapOfPairs` |
  | `model-run/library/globals.ts` | `extremumRow`, `powRow`, `isFiniteRow`, `isNaNRow`, `parseIntRow`, `parseFloatRow`, `toStringRow`, `toNumberRow`, `toBooleanRow` |
  | `model-run/library/table.ts` | `REFERENCE`* |
  | `model-run/expr/branches.ts` | `operates`, `Run.branch`, `Run.choose` |
  | `model-run/expr/plain-objects.ts` | `OBJECT_PROTOTYPE_KEYS`*, `Run.plainObject`, `Run.ownRead` |
  | `model-run/expr/lit.ts` | `evalLit` (case `lit`) |
  | `model-run/expr/lib-const.ts` | `evalLibConst` (case `libConst`) |
  | `model-run/expr/var.ts` | `evalVar` (case `var`) |
  | `model-run/expr/num.ts` | `NUM_DEPTH`, `evalNum` (case `num`) |
  | `model-run/expr/str-concat.ts` | `evalStrConcat` (case `strConcat`) |
  | `model-run/expr/eq.ts` | `Run.compared`, `evalEq` (case `eq`) |
  | `model-run/expr/rel.ts` | `evalRel` (case `rel`) |
  | `model-run/expr/not.ts` | `evalNot` (case `not`) |
  | `model-run/expr/logic.ts` | `Run.testsHeld`, `Run.readsHeldUnion`, `Run.hasValue`, `Run.mergedMember`, `Run.logicLands`, `evalLogic` (case `logic`) |
  | `model-run/expr/cond.ts` | `evalCond` (case `cond`) |
  | `model-run/expr/field.ts` | `Run.sizeRead`, `evalField` (case `field`) |
  | `model-run/expr/index-read.ts` | `Run.indexRead`, `evalIndex` (case `index`) |
  | `model-run/expr/call.ts` | `Run.callExpr` → `evalCall` |
  | `model-run/expr/lib-call.ts` | `Run.libCall` → `evalLibCall` |
  | `model-run/expr/object.ts` | `evalObject` (case `object`) |
  | `model-run/expr/spread-update.ts` | `evalSpreadUpdate` (case `spreadUpdate`) |
  | `model-run/expr/spread-merge.ts` | `evalSpreadMerge` (case `spreadMerge`) |
  | `model-run/expr/array.ts` | `evalArray` (case `array`) |
  | `model-run/expr/lambda.ts` | `evalLambda` (case `lambda`) |
  | `model-run/expr/type-test.ts` | `evalTypeTest` (case `typeTest`) |
  | `model-run/expr/assume-cast.ts` | `evalAssumeCast` (case `assumeCast`) |
  | `model-run/expr/undecided.ts` | `evalExtCall` (case `extCall`), `evalYieldStar` (case `yieldStar`) |
  | `model-run/expr/table.ts` | `FORMS` (new) |
  | `model-run.ts` (entry) | `landingOf`, `converts`, `Verdict`*, `RUNS`, `Evaluation`*, `runConstant`*, `checkConstant`*, and the re-exports |

- Guards that name or scan the old file:
  - `tests/translate-form-guard.test.ts`: the exemption of `model-run.ts` is gone, not widened: no line of it ever tested a form id.
  - `codec-block.test.ts`, `funs.test.ts` read `src` without its directories and would have lost the moved code: they read the directories now (`adapters/` as well).
  - `conversion-point-guard.test.ts` is unchanged: `converts` and `landingOf` stay in `model-run.ts`, and no module of `model-run/` may import `convert.ts`.
  - A planted line, red each time: form id in `expr/lib-call.ts` and `library/table.ts`; `numLiteral` in `expr/lit.ts`; `termination_by` in `library/keyed.ts`; `Option.bind` in `claims.ts` (`core-name-guard`); `evaluate` in `expr/field.ts` (`front-hygiene`); `Object.values` in `expr/object.ts` (`walk-guard`); `conversion(` in `expr/logic.ts`, an import of `convert.ts` in `claims.ts` (`conversion-point-guard`).
  - `.plan/mutation-scope.json` and its test list front files only: not touched, out of `touches`.
- Acceptance:
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → exit 0; `git diff --exit-code fixtures/golden` → exit 0; `gen-corpus-lean.mjs --check` → exit 0, 158 files; `gen-loop-examples.mjs --check` → exit 0
  - Both trees, one script (every tsconfig under the tests of the packages, and every fixture source alone: 2,030 programs, 409 refused by TypeScript itself): the TSIR is identical, and so are 10,408 emitted files, 45,836 declarations, and the verdict, value, depth, work, text and the put-off and unread depth of every binding of 5,780 constants, each run at four budgets (the real one and three small ones, so that each stop is met). A mutant `FIELD_DEPTH = 3` makes the comparison red.
  - 2 of the 2,030 are not compared: `nil-key-at-open-union/recursive`, by its tsconfig and by its file. Its translation does not end on `main` either (T-P6-388).
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
  - `pnpm typecheck:packages` → exit 0
  - The largest new file has 264 lines, the longest function 126 (`stmt`).
  - 28 test files that name the run, and the guards: `npx vitest run --maxWorkers=4 …` → exit 0, 1,652 and 392 passed
  - `check-front-hygiene`, `check-plan`, `check-translate-imports` → exit 0; `check-plan.mjs --touches-diff T-P6-362` → exit 0; the static steps of §9.2 → exit 3 (their pass)
  - `pnpm check`: deferred to the sentinel (§9.2)
- Baseline-only: not measured (no full check, §9.2)
- Probes, mutation → killing test: `Run.holds` true → narrowing-find; `Run.call` without the held depths → constant-kernel-budget (6); no `judged` → mutation-model-run-stmts; `index` without `unwrap` → model-run (9); `extCall`, `yieldStar` answer → mutation-model-run-exprs; `not` inverted → 17; `libConst` without `undefined` → 18; `landingOf` undefined → claimed-nil-constant; `converts` inverted → array-claimed-nils; `declaredIndexKeepsOption` false → unknown-elements-in-constants, true → 29. No survivor.
- The stack of the host: in a cold process a chain of `!`, `+`, `? :` or of calls goes deeper before it ends than on `main` (`+` 403 for 363, `!` 556 for 462), never less.
- Regenerated artifacts: unchanged.
- Flakes: 2 tests failed in one run at a load of about 64: `lake build` of the library inside the test ("Some required targets logged failures"), one of them in `string-relational-comparison.test.ts`, the name of the other was cut from the log. That file and four candidates passed alone at 50 to 60, and every file of that run passed again later.
- Deviations:
  1. The claim was made at 17.7 % idle: the script printed the reading and did not wait for 25 % (§14).
  2. `conversion-point-guard.test.ts` was held by T-P6-293 for more than 3 h. The first layout needed it; §6.3(c) "finish without it" gave the present one. That the guard names a file by its last part is now an instruction of T-P6-360.
  3. The names that changed are in the table (`Run.value` → `unjudged` and so on): a method named like a local could not be a function of that name.
- Open: `truncDiv` was called by nothing before the move and is not now.
- Next: a task that edited `Run` finds its method in the table. `model-run/**` is listed by file on `main`.

### 2026-12-26T22:45Z · wf198-rev-T-P6-362 · review → done
- Verdict: approved. `pnpm check` exits 0: deferred to the sentinel (§9.2). Baseline-only: not measured (no full check).
- The diff is a move: every line of the old file and of the new modules compared as sets, with `this` / `run` and the names of the table made equal. What is left is the wiring (`Evaluators`, `FORMS`), the headers of the cases and comments. No tracker edit; `--touches-diff` → exit 0, 49 paths. Each of the modules of `src/` loads as the first import of a process.
- Comparison of my own, main a01dcfde6 against the branch: the whole translation of 159 recorded programs and each of their constants, and 12,000 random initialisers built as TSIR (functions, loops, throws, casts, spreads, maps, library rows), each at four budgets: 61,003 lines (verdict, costs, value), byte-identical, run with a large host stack.
- With the default stack 46 of these lines differ, all in one direction: main ends in a `RangeError` of the host where the branch reaches `DEPTH_BUDGET` and fails with its reason. All need a recursive function in an initialiser, which `translate` refuses before the run (TSL-E502, tried end to end), so no source reaches it. Deviation 4 is confirmed.
- Mutations: 20 of 20 killed. `Counters`: `apart` without the restore, `within` without `unread`. `calls.ts`: `counted` not restored, `joined` not fresh, `Blocked` without the id, the held depths dropped. No `made` in `spread-update`, `spread-merge`. `size` without `keyed`; prototype keys; `FORMS.cond`, `FORMS.rel` wired to another kind; `landingOf` own type; no `TERM_COST`; `Run.holds` true; a nested block without depth. Planted: a form test in `library/keyed.ts` (translate-form-guard), `function keyKind` in `expr/array.ts` (codec-block), `decreasing_by` in `places.ts` (funs), `siteOf(` in `library/arrays.ts` (conversion-point-guard).
- Gate, on the branch rebased onto a01dcfde6: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4,767 passed, record 9799f163df64e307.
- `main` moved (T-P6-218, T-P6-367: no file of `packages/translate/src`). Rebased onto 1188fe777, and there: typecheck 0; the static steps of §9.2 → exit 3 (their pass); source guards 271 passed; the list of the wave with `scale-bound` and `pipeline` 384 passed; the digest test passed; the translator tests the new commits changed and those of the run, 67 files, 1,393 passed; `tsl-census --corpus generality --check` 0; goldens, corpus and loop examples `--check` 0; `75-lake-corpus` 0.
- Deviations: 1 is a breach of §14 with no effect on the result. 2 and 3 are right: the layout that leaves `converts` and `landingOf` in the entry is also the one with no cycle. The amendment of T-P6-360 names a real hole of that guard.
- Flakes: `constant-names-function.test.ts` (control row, starts Lean) failed once in a second worktree without a build, before any mutant, at a load of about 60; it passed in the suite and in the 67 files.
