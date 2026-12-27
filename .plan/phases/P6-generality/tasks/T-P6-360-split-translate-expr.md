---
id: T-P6-360
title: "Split `translate/src/expr.ts` (4,350 lines) into one module per kind of expression, without changing one byte of output"
phase: P6
lane: translate
status: done
owner: obj-O2
claimed_at: 2026-12-27T00:50Z
size: L
priority: critical-path
depends_on: [T-P6-293]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/expr/absentable.ts"
  - "packages/translate/src/expr/arguments.ts"
  - "packages/translate/src/expr/array.ts"
  - "packages/translate/src/expr/assume-cast.ts"
  - "packages/translate/src/expr/call.ts"
  - "packages/translate/src/expr/claims.ts"
  - "packages/translate/src/expr/cond.ts"
  - "packages/translate/src/expr/conditions.ts"
  - "packages/translate/src/expr/declared-types.ts"
  - "packages/translate/src/expr/element-narrowing.ts"
  - "packages/translate/src/expr/emission.ts"
  - "packages/translate/src/expr/emit.ts"
  - "packages/translate/src/expr/eq.ts"
  - "packages/translate/src/expr/ext-call.ts"
  - "packages/translate/src/expr/fallible.ts"
  - "packages/translate/src/expr/field.ts"
  - "packages/translate/src/expr/flat-chains.ts"
  - "packages/translate/src/expr/held.ts"
  - "packages/translate/src/expr/index-read.ts"
  - "packages/translate/src/expr/iteration.ts"
  - "packages/translate/src/expr/lambda.ts"
  - "packages/translate/src/expr/landing.ts"
  - "packages/translate/src/expr/lib-call.ts"
  - "packages/translate/src/expr/lib-const.ts"
  - "packages/translate/src/expr/lit.ts"
  - "packages/translate/src/expr/logic.ts"
  - "packages/translate/src/expr/narrowing.ts"
  - "packages/translate/src/expr/not.ts"
  - "packages/translate/src/expr/num.ts"
  - "packages/translate/src/expr/object.ts"
  - "packages/translate/src/expr/optional-chain.ts"
  - "packages/translate/src/expr/plain-object.ts"
  - "packages/translate/src/expr/rebinding.ts"
  - "packages/translate/src/expr/rel.ts"
  - "packages/translate/src/expr/spread-merge.ts"
  - "packages/translate/src/expr/spread-update.ts"
  - "packages/translate/src/expr/str-concat.ts"
  - "packages/translate/src/expr/tag-reads.ts"
  - "packages/translate/src/expr/tags.ts"
  - "packages/translate/src/expr/truthiness.ts"
  - "packages/translate/src/expr/tuple.ts"
  - "packages/translate/src/expr/type-relations.ts"
  - "packages/translate/src/expr/type-test.ts"
  - "packages/translate/src/expr/var.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/test/call-callee-guard.test.ts"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "spec/README.md"
hub_exclusive: ["packages/translate/src/expr.ts"]
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-427
---

# T-P6-360 — Split `translate/src/expr.ts` (4,350 lines) into one module per kind of expression, without changing one byte of output

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
`emitExprInner` is a table that names one small module per kind of expression; a new feature edits one of them.

## Why
68 tasks changed this file in 14 days and 51 of them the same 867-line function. Only two may hold it at once, so tasks wait for each other.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. Write the move as a deterministic script in your scratchpad (statements to modules), not by hand. Prepare it before the claim and run it again on the newest `main` right after it, so that the file is held for a short time.
2. The old path stays as a thin entry with the same exported names, so no importer changes.
3. One instance of every cache and table. Shared helpers go to a leaf module; add no new import cycle.
4. Find every place that names the file: `rg -n "<file name>" scripts tests packages/*/test stryker*.json .plan/mutation-scope.json`. A new module inherits the mutation class of the file it came from (D-33).
5. Only moves and the smallest signature needed to pass the shared context. A bug you see is filed, not fixed here.
6. Seams: one module per `case` of the switch, with `eq`, `field`, `call`, `libCall`, `logic`, `typeTest`, `lambda`, `spreadMerge`, `index` and `object` as the large ones; narrowing and landing claims are leaf modules. The dispatch stays exhaustive by type: a missing kind is a compile error.
7. `packages/translate/test/conversion-point-guard.test.ts` names a file by its last part (`path.basename`): a new `expr/stmt.ts` or `model-run/expr.ts` would get the permissions of `src/stmt.ts` or `src/expr.ts`. Name each file by its path below `src` instead, in `violationsIn` and `importViolationsIn`, with a test that a file of the same name in a directory has no permission (found by T-P6-362, whose modules have no such name and no import of `convert.ts`).

## Acceptance criteria
- [x] Output is byte-identical: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` then `git diff --exit-code fixtures/golden` → exit 0, and the emitted Lean text of every translator fixture is the same before and after (compare a hash per fixture, made by one script on both trees)
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
- [x] `pnpm typecheck:packages` exits 0
- [x] Every guard test and script that names the old file by path covers every new module: put a forbidden line in one new module and see the guard fail
- [x] No new file above about 1,000 lines and no function above about 150
- [x] The handoff has a table: old function → new module, for every exported name and every case. The orchestrator re-points the open tasks with it
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T00:56Z · obj-O2 · in-progress → review
- Did: `expr.ts` (4,358 lines) is a thin entry (19 lines, the same 36 exported names) over 44 modules in `packages/translate/src/expr/`. `expr/emit.ts` has `emitExpr` and the dispatch `emitExprInner`, one function for each kind, exhaustive by type. `field` was over 150 lines and is three functions. All else is the old text: apart from the wrappers of the cases, imports, `export` and the module comments, two comments changed (they named a `case` and a place "below").
- The move is a script (`move.mjs`, `layout.mjs`, `edit.mjs`, `build.sh`; kept in `/home/yopu/.local/state/tslean-drafts/split-360/`); a second run gives the same bytes. `iteratedList`, which T-P6-293 added, is in `iteration.ts`.
- Old → new (242 top-level names and 23 cases of the old file, none missing):

  | Case of `emitExprInner` | Function | Module of `packages/translate/src/expr/` |
  |---|---|---|
  | `lit` | `emitLit` | `lit.ts` |
  | `libConst` | `emitLibConst` | `lib-const.ts` |
  | `var` | `emitVar` | `var.ts` |
  | `num` | `emitNum` | `num.ts` |
  | `assumeCast` | `emitAssumeCast` | `assume-cast.ts` |
  | `strConcat` | `emitStrConcat` | `str-concat.ts` |
  | `eq` | `emitEq` | `eq.ts` |
  | `not` | `emitNot` | `not.ts` |
  | `logic` | `emitLogic` | `logic.ts` |
  | `cond` | `emitCond` | `cond.ts` |
  | `field` | `emitField` (its two halves: `emitChainedField`, `emitPresentField`) | `field.ts` |
  | `call` | `emitCall` | `call.ts` |
  | `libCall` | `emitLibCall` | `lib-call.ts` |
  | `extCall` | `emitExtCall` | `ext-call.ts` |
  | `object` | `emitObject` | `object.ts` |
  | `spreadUpdate` | `emitSpreadUpdate` | `spread-update.ts` |
  | `array` | `emitArray` | `array.ts` |
  | `lambda` | `emitLambda` | `lambda.ts` |
  | `typeTest` | `emitTypeTest` | `type-test.ts` |
  | `index` | `emitIndex` | `index-read.ts` |
  | `spreadMerge` | `emitSpreadMerge` | `spread-merge.ts` |
  | `rel` | `emitRel` | `rel.ts` |
  | `yieldStar`, `default` | `effect.ts#emitYieldStar`, `assertNever` | `emit.ts` |

  | Module | The names of the old file it has (**bold**: exported by `expr.ts`, as before) |
  |---|---|
  | `absentable.ts` | `emitAbsentableRead`, `carrierAt` |
  | `arguments.ts` | `emitArgs`, `atDeclaredError`, `refuseDroppedLocalWrite` |
  | `assume-cast.ts` | `typedNone` |
  | `call.ts` | `clockArgument`, `optionCallee`, `assertCalleeApplicable`, `calleeParams`, `omittedArguments`, `emitSettledCall` |
  | `claims.ts` | `claimedContainer`, `claimedRead`, **`checksResult`**, `claimedResult`, `checkHeldRecord`, **`namedType`** |
  | `cond.ts` | `matchedConditional`, `conditional`, `EmittedConditional`, `flatConditional`, `conditionalRungs` |
  | `conditions.ts` | **`emitTest`**, `conditionOf`, `boolLogic` |
  | `declared-types.ts` | `localType`, `RecordDecl`, `recordDecl`, `presentType`, `ofPresent`, `fieldNames`, `recordMember`, `fieldTypeOf`, `isOptionFieldOf`, `typeName`, `lengthRowOf`, `hasProperty`, `isBoolType`, `isNumberPayload`, `comparedType`, `TupleType`, `tupleOf`, `receiverTuple`, `MapType`, `plainObjectOf`, `mapReceiver`, `NilKind`, `chainPayload`, `isBothNils`, `bothOption`, `neverNullish`, `leanIsOption`, `assertNoNestedOption`, `isContainer`, `moduleFunctionSig`, `constLocalIndex`, `constLocals`, `initialiserOf` |
  | `element-narrowing.ts` | `NarrowingStep`, `predicateNarrowing`, `elementNarrowing`, `kindsNarrowing`, `narrowingSteps`, `refuseNarrowing`, `contentsNarrowing`, `tagCheck`, `valueCheck`, `kindOfTag` |
  | `emission.ts` | **`Emission`**, **`ConversionOverride`**, **`tyOf`**, **`declsOf`**, `pure`, `render`, `arg`, `numLit`, **`indentBlock`**, `bindMonadic`, `conditionalBinding`, `recordTerm`, `ascribed` |
  | `emit.ts` | **`emitExpr`**, `emitOperand`, `typedFunctions`, `resultOf`, `emitExprInner`, **`emitExprDo`** |
  | `eq.ts` | `optionalNumberComparison`, `nilConstKind`, `nilOperandKind`, `optionNone`, `nilableCarrier`, `typeofUnionEquality` |
  | `fallible.ts` | **`NUM_OP_TABLE`**, **`NUM_OPS`**, **`allNumOpsCovered`**, `NO_DECLS`, **`isMonadic`**, `readsCarrierOffKind`, **`namesCarrier`**, `testedCarrier`, `holdsCarrier`, `isStringOperand` |
  | `field.ts` | `memberFieldReceiver` |
  | `flat-chains.ts` | **`FLAT_CHAIN_MIN`**, **`flatChains`**, **`writesLocal`**, **`thunkList`**, **`JOIN_RUN`**, `joined`, `appended`, **`someHolds`** |
  | `held.ts` | `storedType`, `presentStored`, `storedValue`, `storedReceiver`, `claimedRecord`, `claimedPlace`, `heldRecord`, `storedRecord`, `claimsUnion`, `heldKinds`, **`ofHeldKind`**, `heldAs`, `heldType`, `testsHeldUnion`, `heldNilLands`, `assignedType`, `refuseField`, `requireField` |
  | `index-read.ts` | **`emitIndex`** |
  | `iteration.ts` | **`iterableList`**, **`iteratedList`**, **`iterableElem`**, `codePoints`, `mapEntries`, `setValues` |
  | `landing.ts` | `LandingClaims`, `landingClaims`, `assertedType`, `Conditional`, `landsUnchanged`, **`checkedClaims`** |
  | `lib-call.ts` | `ROW_RECEIVER`, `emitClockRead` |
  | `lib-const.ts` | `undefinedDoc` |
  | `logic.ts` | `emitLeft`, `optionNullish`, **`consumedAt`**, `nilableLogic`, `memberTest`, `nullishOf`, `chainOperands`, `flatChain`, `valueLogic`, `falsyLogic`, `falsyPart`, `landedTest` |
  | `narrowing.ts` | `optionRef`, `narrow`, `UnionDecl`, `variantNarrowing`, `VariantNarrowing`, `classNarrowing`, `MemberNarrowing`, `memberNarrowing`, `memberNarrowed`, `refuseMemberWhole`, `narrowedVariant`, `variantsNarrowing`, `someVariants`, `narrowedKind`, `optionOfNarrowed`, `presentNarrowing`, `presentNarrowed`, `narrowedNil`, `narrowedPayload` |
  | `optional-chain.ts` | `chainOption`, `refuseChainOfBothNils`, `emitOptionalChainCall`, `elementOptionOf`, `flattenOption` |
  | `plain-object.ts` | `emitPlainObjectRead` |
  | `rebinding.ts` | `emitRebinding`, `emitNilableRebinding`, `emitTakenRead`, `joinTaken` |
  | `rel.ts` | `emitRel` |
  | `spread-merge.ts` | `Supplier`, `emitSpreadMerge` |
  | `str-concat.ts` | `concatenated`, **`stringPart`** |
  | `tag-reads.ts` | `storedUnionTag`, `tagFieldComparison`, `optionTagFn`, `optionTagOf`, `emitOptionTag`, `optionRecordTag` |
  | `tags.ts` | `GivenField`, `checkedTags`, `givenTags`, **`assignedTag`**, **`tagOfPlace`**, **`isVariantTag`**, `placeType`, `writesTag`, `MergeItem`, `MergedTag`, `TagGiver`, `mergedTag` |
  | `truthiness.ts` | **`truthiness`**, `optionTest`, **`testDoc`** |
  | `tuple.ts` | **`tupleProjection`**, `emitTupleRead`, `emitChainedTupleRead`, `emitTupleLiteral` |
  | `type-relations.ts` | `sameCalls`, `sameTypeText`, `sameLeanType`, `heldTag`, **`recordTags`**, `claimedTags`, `landingRecords`, `parameterAt`, `claimsTag`, `claimsRecordTag`, `sameHeldType`, `sameShape`, `UNINTERPRETED`, `valueKind`, `claimsAnotherKind`, `claimedFunction`, `refuseKind` |
  | `type-test.ts` | `typeofTag`, `typeofUnionOperand`, `typeofTerm`, `unionIsArrayTerm`, `instanceofDateTerm`, `typeofDecision`, `typeTestDecision` |

- Import cycle: before, one of 44 files with `expr.ts` in it; now the same one with its 44 modules (88), and no second one. Inside `expr/` the only edges that close a cycle are those back into `emit.ts` (an operand is an expression). T-P6-372 breaks it.
- Guards that name or scan the old file:
  - `conversion-point-guard`: files are named by their path below `src` (instruction 7), with tests that a file of the same name in a directory has no permission; the permissions of `expr.ts` are given to the modules that use them, name by name.
  - `call-callee-guard`: scans the whole of `src` (it read 7 files).
  - `t-p5-08-adapter-boundary`, BEH-EL-025, INV-EL-021, `spec/traceability.md`: the seam `expr.ts` is `expr/call.ts`, `emit.ts`, `ext-call.ts`, `lib-call.ts` (CCR-EL-427).
  - `.plan/mutation-scope.json` and its test list front files only: not touched, out of `touches`.
- Acceptance (code commit, tree 0bb893c385ff, base affa3ba4d):
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → exit 0; `git diff --exit-code fixtures/golden` → exit 0; `gen-corpus-lean.mjs --check` → exit 0; `gen-loop-examples.mjs --check` → exit 0
  - `node scripts/compare-outputs.mjs` → exit 0: `0 of 615 programs changed (outcome 0, TSIR 0, Lean 0); 0 new, 0 gone; 1 without an end on both sides; 1 with an error thrown on both sides; affa3ba4d → worktree; before 615 run, 0 from the store; after 615 run, 0 from the store`. So 613 have an output to compare. A space planted in `expr/not.ts` turns it red (1 of 1 on `fixtures/truthiness/`).
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
  - `pnpm typecheck:packages` → exit 0
  - `npx vitest run --maxWorkers=4` over the 28 test files that name `expr.ts` or a module of it and the 14 guard and source-reading files (41 files, one is in both) → exit 0, 1,353 passed
  - A forbidden line planted in `expr/plain-object.ts`, each red and naming the module: `translate-form-guard`, `builtin-facts-guard`, `declaration-lens-guard`, `id-grammar-guard`, `t-p5-08-adapter-boundary`, `conversion-point-guard` (R2, R3, import), `call-callee-guard`, `core-name-guard`, `walk-guard`, `check-builtin-ids`, `module-load-order`
  - Largest module: `logic.ts`, 427 lines. Longest function: `emitEq`, 119.
  - `check-front-hygiene`, `check-translate-imports`, `check-builtin-ids`, `check-plan`, `check-plan --touches-diff T-P6-360`, `check-registries`, `check-links`, `check-ccr` → exit 0
  - `pnpm check`: deferred to the sentinel (§9.2)
- Baseline-only: not measured (no full run).
- Probes: the case `not` taken out of the dispatch → compile error TS2345 at `assertNever`; the planted lines and the space above.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Evidence: this entry.
- Deviations:
  1. §7(c) asks the implementer for the full check and the package suites on a rewiring; neither was run, on the coordinator's instruction. The reviewer runs the suite of `packages/translate`.
  2. The claim was made at 9.5 % idle processor, below the 25 % of §14: the status was printed but not read before the claim.
  3. The touches were amended once on `main` (affa3ba4d): `expr/places.ts` became `expr/declared-types.ts`.
  4. The hub entry of §8.1 is not removed here: the list changes only by a plan commit, and `check-plan` refuses the `hub_exclusive` of an active task that names no hub. The change is ready and tested with this task at `done` (`tests/check-plan.test.ts` 255 passed): `git apply /home/yopu/.local/state/tslean-drafts/split-360/hub-after-merge.patch`.
- Open: comments elsewhere in `packages/translate` still say `expr.ts#name` for names that are now in a module (`held-types.ts`, `convert.ts`, `model-run/**`, tests). Those files are outside the touches; the table resolves each.
- Next: a task that edits a kind takes its module from the first table, and `emit.ts` only for a new kind.

### 2026-12-27T01:22Z · obj-O2-rev-360 · review → done
- Did: independent review; approved and merged. One repair (below); no change of `packages/translate/src`.
- That it is a move (a script of my own over the syntax trees, not the implementer's): 240 of the 242 top-level statements of the old file are in a module with the same text; the other two are `emitExprInner` (taken apart) and `typeofUnionEquality` (one comment). 20 of the 24 arms of the switch are the same lines in the same order: 18 as functions, `yieldStar` and `default` as they were. `index`, `spreadMerge` and `rel` called their function before too. Of `field`, only the line `if (chained !== undefined) {` is not found in order: it is now the call of `emitChainedField`. Every imported name comes from the same module as before; no name is defined twice, so there is one `constLocalIndex` and one `flatChains`. The entry exports the same 36 names. Inside `expr/`, no cycle is left when the edges to `emit.ts` are taken away; no module imports `expr.ts`.
- The table: all 242 names and all cases checked by script against the modules, none wrong, none missing.
- Repair: check-step 65 was red. The first test of "the unwrap has one home" had a new title, and `stryker.config.skip.json` names it by the old one. The title is back (it is still true: `case "call"` is `emitCall`), with a comment that says who reads it.
- Acceptance and gate (rebased onto 003f776b4):
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4,849 passed in 344 files (record 1fda715369d08395); `main` moved after it by plan commits only
  - the static steps of §9.2 rule 3 → exit 3 (its pass), 17 steps ok
  - `npx vitest run tests/*guard*.test.ts packages/*/test/*guard*.test.ts` with `spread-calls`, `t-p5-08-adapter-boundary`, `mutation-scope` → exit 0, 291 passed
  - `npx vitest run packages/cli/test/scale-bound.test.ts packages/cli/test/pipeline.test.ts` → exit 0, 71 passed; the report digest of `verify.test.ts` → exit 0
  - `npx vitest run tests/test-tree-purity.test.ts tests/unsound-programs-open-tasks.test.ts`, at status `done` → exit 0, Tests 38 passed (38)
  - `pnpm typecheck:packages`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `tsl-census --corpus generality --check`, `check-plan`, `check-plan --touches-diff T-P6-360`, `check-registries`, `check-links`, `check-ccr` → exit 0
  - `node scripts/compare-outputs.mjs --package translate` → `0 of 615 programs changed; before 0 run, 615 from the store; after 615 run, 0 from the store` (run anew: a comment changed the key). The "before" side is a checkout of affa3ba4d with its own packages, and the tool refuses code from outside the key. Control: another name for a bound variable in `expr/field.ts` changes 51 of 615.
  - `pnpm check`: deferred to the sentinel (§9.2). The recorded TSIR needs no check: no front-end change.
- Baseline-only: not measured (no full run).
- Probes: planted, each red and naming the module: `translate-form-guard` (`held.ts`), `builtin-facts-guard` (`tags.ts`), `declaration-lens-guard` (`narrowing.ts`), `id-grammar-guard` (`type-relations.ts`), adapter boundary (`logic.ts` a code, `eq.ts` an import), `conversion-point-guard` R1 (`object.ts`), R2 (`tuple.ts`, and a second call in `emit.ts` and `landing.ts`), R3 (`index-read.ts`), import (`cond.ts`), `call-callee-guard` (`lambda.ts`, and a second call in `call.ts`), `core-name-guard` (`optional-chain.ts`), `walk-guard` (`iteration.ts`), `spread-calls` (`conditions.ts`), `check-builtin-ids` (`claims.ts`), `check-lean-seam` (`str-concat.ts`), `codec-block` (`truthiness.ts`), `funs` (`rebinding.ts`), `module-load-order` (`not.ts`, a read before its definition). The arm `typeTest` taken out of the dispatch → TS2345.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Evidence: this entry.
- Deviations: none of my own; the implementer's four are accepted.
- Open: none.
- Next: the hub entry of §8.1 goes in a plan commit after the merge.

### 2026-12-27T01:51Z · obj-O2-rev-360 · done → done (correction)
- Did: the entry above says that `main` moved after the suite "by plan commits only". That is wrong: T-P6-391 (003f776b4, code and tests of `packages/cli` and `packages/drt`, tests of `packages/translate`, `vitest.config.ts`) had merged as well, and this task was merged onto it before the checks it can affect were run again. They were run right after the merge, on the merged tree (ef3e2a311).
- Acceptance: all green.
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4,854 passed in 345 files (record ed735401feb2f52a)
  - the static steps of §9.2 rule 3 → exit 3 (its pass)
  - the test files T-P6-391 changed, `tests/vitest-projects.test.ts`, `module-load-order` and all guards → exit 0, 467 passed
  - `scale-bound` and `pipeline` of `packages/cli` → exit 0, 71 passed; the report digest of `verify.test.ts` → exit 0
- Deviations: the merge came before these runs, against §9 step 3.
- Next: the hub entry of §8.1 is gone (e95feb49b).
