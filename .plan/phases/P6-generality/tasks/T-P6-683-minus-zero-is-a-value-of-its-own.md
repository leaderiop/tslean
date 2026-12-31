---
id: T-P6-683
title: "-0 is a value of its own in the model, so that 0 and -0 are never provably equal"
phase: P6
lane: lean
status: done
owner: obj-O1
claimed_at: 2026-12-30T19:10Z
size: L
priority: critical-path
depends_on: [T-P6-680]
human_gate: null
touches:
  - ".reports/tsl/census/generality/"
  - ".reports/tsl/drt/mutation.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - "docs/cli.md"
  - "docs/getting-started.md"
  - "fixtures/README.md"
  - "fixtures/golden/tsir/**"
  - "fixtures/test262/README.md"
  - "fixtures/test262/pairs.json"
  - "lean/TsLean/Array.lean"
  - "lean/TsLean/Examples/EmittedLoopProofs.lean"
  - "lean/TsLean/Examples/EmittedLoops.lean"
  - "lean/TsLean/Examples/Throw.lean"
  - "lean/TsLean/External.lean"
  - "lean/TsLean/Global.lean"
  - "lean/TsLean/Lib/Date.lean"
  - "lean/TsLean/Lib/DateOracle.lean"
  - "lean/TsLean/Lib/Json.lean"
  - "lean/TsLean/Map.lean"
  - "lean/TsLean/Math.lean"
  - "lean/TsLean/Num.lean"
  - "lean/TsLean/Oracle.lean"
  - "lean/TsLean/Result.lean"
  - "lean/TsLean/Set.lean"
  - "lean/TsLean/Spec.lean"
  - "lean/TsLean/String.lean"
  - "lean/TsLean/Tests.lean"
  - "lean/TsLean/Tests/Carries.lean"
  - "lean/TsLean/Tests/Facade.lean"
  - "lean/TsLean/Tests/GridArray.lean"
  - "lean/TsLean/Tests/GridCollections.lean"
  - "lean/TsLean/Tests/GridDate.lean"
  - "lean/TsLean/Tests/GridDateObjects.lean"
  - "lean/TsLean/Tests/GridDateZones.lean"
  - "lean/TsLean/Tests/GridFraction.lean"
  - "lean/TsLean/Tests/GridGlobals.lean"
  - "lean/TsLean/Tests/GridNum.lean"
  - "lean/TsLean/Tests/GridNumBoundary.lean"
  - "lean/TsLean/Tests/GridRelational.lean"
  - "lean/TsLean/Tests/GridString.lean"
  - "lean/TsLean/Tests/MathCallee.lean"
  - "lean/TsLean/Tests/MinusZero.lean"
  - "lean/TsLean/Tests/Oracle.lean"
  - "lean/TsLean/Value.lean"
  - "lean/TsLeanJudge.lean"
  - "packages/cli/src/assumption-families.ts"
  - "packages/cli/src/claims.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/lean/judge-built.ts"
  - "packages/cli/src/lean/zeros.ts"
  - "packages/cli/src/model-stops.ts"
  - "packages/cli/src/theorem-words.ts"
  - "packages/cli/test/analyze-class-objects.test.ts"
  - "packages/cli/test/analyze-declared-values.test.ts"
  - "packages/cli/test/assumption-texts.test.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - "packages/cli/test/fixtures/analyze-class-objects/src/input.ts"
  - "packages/cli/test/fixtures/analyze-declared-values/src/contracts.ts"
  - "packages/cli/test/fixtures/drt-blind-spots/callbacks.ts"
  - "packages/cli/test/fixtures/lean/audit-source-token.scenario.json"
  - "packages/cli/test/fixtures/lean/external-hypothesis.scenario.json"
  - "packages/cli/test/fixtures/lean/introspection-failure.scenario.json"
  - "packages/cli/test/fixtures/lean/project-broken-proof.scenario.json"
  - "packages/cli/test/fixtures/lean/project-external-hypothesis.scenario.json"
  - "packages/cli/test/fixtures/lean/project-introspection-failure.scenario.json"
  - "packages/cli/test/fixtures/lean/project-skip-kernel.scenario.json"
  - "packages/cli/test/fixtures/lean/project-sorry.scenario.json"
  - "packages/cli/test/fixtures/lean/skip-kernel.scenario.json"
  - "packages/cli/test/fixtures/lean/sorry-proof.scenario.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/test/merged-values.test.ts"
  - "packages/cli/test/model-stops-join.test.ts"
  - "packages/cli/test/model-stops.test.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/report-size.test.ts"
  - "packages/cli/test/report.test.ts"
  - "packages/cli/test/smt-differential.test.ts"
  - "packages/cli/test/theorem-notes-on-screen.test.ts"
  - "packages/cli/test/two-numbers.test.ts"
  - "packages/cli/test/zeros-carries.test.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/handed.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/arbitrary.test.ts"
  - "packages/drt/test/compare.test.ts"
  - "packages/drt/test/handed.test.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/drt/test/unknown-lean.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/function-parameter-determinism.test.ts"
  - "packages/smt/src/encode.ts"
  - "packages/smt/src/names.ts"
  - "packages/smt/src/plan.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/test/names.test.ts"
  - "packages/smt/test/plan.test.ts"
  - "packages/smt/test/precision.test.ts"
  - "packages/smt/test/reify.test.ts"
  - "packages/smt/test/string-bound.test.ts"
  - "packages/translate/src/expr/eq.ts"
  - "packages/translate/src/expr/truthiness.ts"
  - "packages/translate/src/external-operands.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/model-run/library/keyed.ts"
  - "packages/translate/src/model-run/number-text.ts"
  - "packages/translate/src/model-run/numbers.ts"
  - "packages/translate/src/model-run/stops.ts"
  - "packages/translate/src/model-run/values.ts"
  - "packages/translate/src/print.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/codec-block.test.ts"
  - "packages/translate/test/collection-constructors.test.ts"
  - "packages/translate/test/constant-initialiser-17.test.ts"
  - "packages/translate/test/effect-oracle.test.ts"
  - "packages/translate/test/exponentiation.test.ts"
  - "packages/translate/test/expression-chain-depth.test.ts"
  - "packages/translate/test/external-lossy-arguments.test.ts"
  - "packages/translate/test/fixtures/constant-initialiser-17/forms/input.ts"
  - "packages/translate/test/fixtures/constant-initialiser-17/headline/input.ts"
  - "packages/translate/test/fixtures/date-local-time/zones.json"
  - "packages/translate/test/fixtures/mutation-model-run/harness.ts"
  - "packages/translate/test/fixtures/typeof-value-in-constants/input.ts"
  - "packages/translate/test/minus-zero-census.test.ts"
  - "packages/translate/test/mixed-logical-condition.test.ts"
  - "packages/translate/test/model-run.test.ts"
  - "packages/translate/test/mutation-emit-print.test.ts"
  - "packages/translate/test/mutation-expr-s03.test.ts"
  - "packages/translate/test/mutation-expr-s04.test.ts"
  - "packages/translate/test/mutation-expr-s06.test.ts"
  - "packages/translate/test/mutation-expr-s07.test.ts"
  - "packages/translate/test/mutation-model-run-library.test.ts"
  - "packages/translate/test/mutation-model-run-numbers.test.ts"
  - "packages/translate/test/mutation-model-run-stmts.test.ts"
  - "packages/translate/test/option-truthiness-if.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/support/runs-as-node.ts"
  - "packages/translate/test/support/throw-free.ts"
  - "packages/translate/test/support/value-printer.ts"
  - "packages/translate/test/typeof-value-in-constants.test.ts"
  - "packages/translate/test/unknown-codec.test.ts"
  - "packages/translate/test/value-printer-guard.test.ts"
  - "packages/translate/test/value-printer.test.ts"
  - "packages/tsir/src/builtins/external-operands.ts"
  - "packages/tsir/src/merged-values.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/external-operands.test.ts"
  - "packages/tsir/test/value.test.ts"
  - "proof/TsLeanProofs/DecisionFold.lean"
  - "proof/TsLeanProofs/FieldPathShape.lean"
  - "proof/TsLeanProofs/Generality/A/SemverProofs.lean"
  - "proof/TsLeanProofs/Generality/B/TempoProofs.lean"
  - "proof/TsLeanProofs/JsonDepthGuard.lean"
  - "proof/TsLeanProofs/JsonPredicates.lean"
  - "proof/TsLeanProofs/LedgerAccounting.lean"
  - "proof/TsLeanProofs/PredicateAgreement.lean"
  - "proof/TsLeanProofs/TransferSafety.lean"
  - "scripts/check-lean-seam.mjs"
  - "scripts/drt-mutation.d.mts"
  - "scripts/drt-mutation.mjs"
  - "scripts/grids/array.mjs"
  - "scripts/grids/collections.mjs"
  - "scripts/grids/date-objects.mjs"
  - "scripts/grids/date-zones.mjs"
  - "scripts/grids/date.mjs"
  - "scripts/grids/fraction.mjs"
  - "scripts/grids/globals.mjs"
  - "scripts/grids/num-boundary.mjs"
  - "scripts/grids/num.mjs"
  - "scripts/grids/relational.mjs"
  - "scripts/grids/string.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/test262-subset.mjs"
  - "spec/behaviors/001-tslean-foundation.md"
  - "spec/changes/CCR-EL-683.md"
  - "spec/components/006-jsnum-semantics.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/010-smt-analyzer.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/013-tsl-report.md"
  - "spec/components/014-jsarray-semantics.md"
  - "spec/components/015-jscollections-semantics.md"
  - "spec/decisions/007-jsresult-carrier.md"
  - "spec/decisions/008-jsnum-checked-safe-integers.md"
  - "spec/decisions/019-binary64-numbers.md"
  - "tests/drt-mutation-key.test.ts"
  - "vitest.config.ts"
kpis: [TSL-S1]
adrs: [ADR-EL-008, ADR-EL-019]
evidence: []
ccr: CCR-EL-683
---

# T-P6-683 — -0 is a value of its own

> **Filed 2026-12-30 under PROTOCOL §16** (O1) by obj-O1 on the coordinator's decision about T-P6-680. It is for obj-O1, directly behind T-P6-680.

## Goal
`0` and `-0` are two values of `JsNum`. No theorem says that they are one, and no claim needs the condition of T-P6-680 any more.

## Why
The model folds `-0` into `int 0`, so `A.zero = A.minus` is proved by `rfl` for the answers 0 and -0, which `Object.is` and `1 / x` tell apart. A theorem of `FieldPathShape`, that two different numbers are always ordered, is false in Node for these two.

## Read first
- T-P6-680, the answer to instruction 1, and the trial branch `tsl/O1-zero-trial` (f8532b96d)
- [ADR-EL-019](../../../../spec/decisions/019-binary64-numbers.md), the rule for `-0`

## Instructions
1. A constructor for `-0`. Every operation gives the zero that ECMA-262 gives, and `===`, `<`, SameValueZero, keys, indices and texts hold the two equal.
2. The lemmas for `*`, `/`, `%`, unary `-` and the rounding functions get the condition "the result is not -0"; `+` and `-` do not.
3. **Read each catch-all row (`| _ => …`) on a number, one by one,** in the library and in the generated text, and list them here with the verdict. Lean reports none of them: in the trial `xs[-0]` became `undefined`.
4. The grids hold -0 in every place where a number stands, compared with Node.
5. Repair the theorem of `FieldPathShape`.
6. Take away the condition of T-P6-680 for 0 and -0, and the refusals that rest on the sign of a zero, each with its row.

## The catch-all rows on a number (instruction 3)
Read one by one in `lean/TsLean`, its `Lib`, and the text that the translator writes. "Row" says that -0 fell in the catch-all row and has a row of its own now. `TsLean.Tests.MinusZero` has a theorem for each function named here, and `packages/translate/test/minus-zero-census.test.ts` names each function without one.

| Function | What the catch-all row answers | Verdict on -0 |
|---|---|---|
| `JsNum.isSafeInt`, `isInteger`, `isSafeInteger`, `isFinite` | no | Row: yes |
| `JsNum.isNaN`, `isFraction` | no | Right: -0 is neither |
| `JsNum.add`, `mul`, `sub` | an infinity, NaN or a fraction on one side | Right with NaN and infinity in `add`; rows for -0 with an integer, with -0 and, in `mul`, with infinities and fractions |
| `JsNum.div`, `floorDiv`, `truncDiv`, `mod` | the last row: a fraction, `nonIntegral` | Rows for -0 as dividend and as divisor. What is left has a fraction |
| `JsNum.pow` | exponent NaN; base NaN; base a fraction | Rows: exponent -0 is 1; base -0 with an integer, a fraction and an infinity |
| `JsNum.lt`, `le` | an infinity on one side | Rows for -0 with an integer, -0 and a fraction; the infinite rows are right |
| `JsNum.strictEq` | no | Rows: -0 equals 0 and -0 |
| `JsNum.hasNan`, `hasFrac` | goes on | Right |
| `JsNum.minStep`, `maxStep` | the candidate | Rows: -0 is below 0 |
| `JsKey.sameValueZero`, `Unknown.sameValueZero` | structural equality | Rows: -0 equals 0 |
| `Array.sameValueZeroNumM` | `strictEq` | Right |
| `Array.canonicalIndex?` | `none` | Row: index 0. The trial had `undefined` for `xs[-0]` here |
| `Map.isIndexEntry`, `entryIndex`, `ownEntries` | the key is no string | Right |
| `Unknown.asNum`, `asStr`, …, `isNull`, `isUndef`, `hasProperty`, `ownFields` | another kind | Right: they look at the kind |
| `JsStrNum.lt`, `le` | both to numbers, then `JsNum.lt` and `le` | Right |
| `JsString.indexOf`, `lastIndexOf`, `includes` and the others with a position | no fraction: a second match that names each kind | Rows in the second match |
| `JsDate.utc` | not all are integers: `nonIntegral` | `integer?` has a row: -0 is 0 |
| `JsDate.validTime` | no | Right: a time value is never -0 (TimeClip) |
| `JsDate.utcField`, `localField`, `getTimezoneOffset`, the setters, `encCell` | the date is invalid | Right by `Cell.valid` |
| `Oracle.keyAdmits` | the key has another kind | Row: no key is -0 |
| `Json.dNum` and the other decoders | another kind | Right |
| `External.items`, `nilable`, `key` | nothing to check | Right; `whole` has a row |
| Written text: truthiness of a number | true | Row: false |
| Written text: `===` against the label 0 of a `switch` | `==` of `JsNum` | `x == 0 \|\| x == -0` |
| Written text: a union of kinds, a variant, an option | another constructor | Right: they look at the constructor |

## Acceptance criteria
- [x] The list of the catch-all rows stands here
- [x] The programs of T-P6-680 with 0 and -0 are not PROVEN; red before the change
- [x] Every operation equals Node on the grid with -0 (compared by `Object.is`)
- [x] Hand-applied mutants of each changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
Arithmetic on fractions (T-P11-02 to T-P11-05).

## Handoff log

### 2026-12-30T22:46Z · obj-O1 · claimed → review
- **Did:** `JsNum.negZero` is a value beside `int 0`. Every operation gives the zero that ECMA-262 gives. `===`, `<`, SameValueZero, keys, indices and texts hold the two equal. `TsLean.Tests.MinusZero` has one theorem for each function of the library on numbers, which says what it does with -0. A function without one stops the build.
- **Gone:** the boundary `zeros` with `packages/cli/src/lean/zeros.ts` and `TsLean.Tests.Carries`, the stop `signOfZero`, `External.signed`, the entry for 0 and -0 in the table of merged values, and the note on a written zero.
- **Red before, green now:** on T-P6-680, `A.zero = A.minus` for the answers 0 and -0 was PROVEN by `rfl`. Now its negation is PROVEN. `packages/cli/test/two-numbers.test.ts` holds it, with 33 programs on a zero whose answers are compared with Node by `Object.is`.
- **Claims that change** (verify report, against the head of round 3, 7978228f9; 956 of 956 PROVEN on both):
  - 242 theorems of the corpus lose the condition `zeros`.
  - `FieldPathShape.lt_asymm_of_ne`: the condition is `strictEq a b ≠ true`, no longer `a ≠ b`. This is instruction 5: 0 and -0 are different and not ordered.
  - `JsonPredicates.containsValue_zero`: says it for `[0].includes(-0)` and `[-0].includes(0)`.
  - `FieldPathShape.compareShapes_symm`, `compareFieldPaths_symm`: use the axiom `Classical.choice` too.
  - Semver (step 89, 26 PROVEN): `compareNumber_antisymm` and `compareIdentifier_antisymm` say that the swapped answer is `0 - r`, no longer `-r`. For equal inputs `-r` is -0 and the program answers 0, so the old statement is false now.
  - Tempo (step 89): 84 PROVEN.
- **Tests with another expectation, and why:** `smt-differential`: `negZeroDiv` and `negZeroLit` are `exact`, no longer `havoc`, since the solver now has the zero. `external-lossy-arguments`, `mixed-logical-condition`, `exponentiation`: what was refused or stopped for the sign of a zero has an answer. `analyze-class-objects`: other contracts, so that only NaN breaks them.
- **The condition of instruction 2:** `mul` has it as `a * b ≠ 0 ∨ (0 ≤ a ∧ 0 ≤ b)`; `+` and `-` have none.
- **Probes:** 53 hand-applied mistakes. TypeScript 37: 25 killed at first; the 12 others got rows and are killed. Lean 16: each fails the build, among them a deleted theorem and a theorem about another function.
- **Join:** onto 7978228f9, my commits alone. Conflicts only in generated files. By hand: the row of `pipeline.test.ts` without `zeros`.
- **Commands on the joined tree:** `tsc`, `gen-lean-grids --check`, goldens, recordings, scenarios, `drt --profile pr`, `verify --gate`, step 89: exit 0. `gate.mjs --only` static-steps, test-lists, source-readers, source-rows: green.
- **Tests on the joined tree:** 106 files, 3,369 tests passed, exit 0 (8cfbc55f1): every file that this task or round 3 changes, and all of `packages/smt`, most of which the gate leaves out. Then moved onto main 6be2d5b9f; the content is the same but for three lines of main in `spec/CHANGES.md`.
- **`features/`, which the gate leaves out too:** all 15 files, 231 tests passed, exit 0, on 4d2bbf2d4.
- **Before the join, on 5a3b698ca:** test262 offline, exit 0, 99.61 % of the tests; `check-gate-readers --any --since 0` ok; `lower-panic-fixtures`, `deep-types-cost`, `construct-coverage`: 281 passed.
- **Not run:** whole suites, `pnpm check`, Stryker, the whole `throw-free` shares.
- **For the landing:** the change of `packages/drt` and `lean/TsLean` makes all 717 results of `drt-mutation` older than the library. Step 86 is green on the joined tree (exit 0) and says so; the round that ends all records has to run them again.
- **Baseline-only:** no. **Flakes:** none seen.
- **Next:** T-P6-741 (the size of one definition) is not a part of this.

### 2026-12-30T23:09Z · obj-O1-rev-262 · review → done
- **Did:** read the model, the translator, the solver, the comparator and the report, approved. `JsNum.negZero` stands beside `int 0`, `=` on `JsNum` is `Object.is`, and nothing folds on the way in or out.
- **Programs other than the author's**, extracted, translated, and run in Node and in Lean:
  - 188 functions at eleven numbers, 0 and -0 among them: operators, `Math`, lists, maps, sets, texts, `Number` and `JSON`, loops, comparisons. 28 of them call an external without a definition, where a comparison says nothing. Of the other 1760 rows, 1688 are equal, and in 72 the model stops, at a fraction or at a comparator that gives NaN; none of the 72 is at a zero. All 320 rows at a zero are equal.
  - 56 functions for what takes a value from a type or a test: -0 has the type `0`, so a parameter, a field, a constant or a union of literals, `x === 0 ? 1 / x : 9`, a `switch` with the label 0 or -0, `typeof`, `find`, `filter`, defaults, stable sorts. 616 of 616 rows equal, 112 at a zero.
- **The solver:** each of its 14 operators on numbers, evaluated by z3 on a grid of 17 numbers and compared with Node: 2414 terms, 1635 as Node, 765 left open by the encoding, 14 a quotient whose fraction part the caller gives. Control: without the sign rule 69 more are wrong, and without the row for -0 + -0 one.
- **The list of catch-all rows:** `TsLean.Tests.MinusZero` has a theorem for each function and stops the build without one; read, and built here. Not covered by it is the text that the translator writes; the programs above are for that.
- **By the author, not repeated:** the verify report (956 PROVEN), Semver and Tempo, `drt --profile pr`, test262, the 53 mistakes, the other 70 of the 106 test files.
- **Run by me** on 4d2bbf2d4 (b3010012f adds one line to the entry above): the 36 test files that the change touches, 1815 of 1816; `static-steps`, `guards`, `source-readers`, `source-rows` 0.
- **One red, not of this task:** a row of `pipeline.test.ts` (T-P6-448) found no `.lake/build/ir/TsLean/Map.c.o.export`. My tree was fresh, and it seems that another test still made the object files of the library while this one copied them; I did not prove that. The row alone is green twice.
- **For the landing:** the change of the library makes the 717 results of `drt-mutation` older than it, as the author says.
- **Not run:** `pnpm check`, whole suites. Whole suites: in the gate.

### 2026-12-31T00:20Z · obj-O1 · done → review
- **Did:** two repairs, asked for by the reviewer and by the landing place. The model, the translator and the solver are unchanged.
  - The register `EQUIVALENT` said of `>=` to `>` in `joinLabel` and `meetLabel` (`apps/label-lattice.ts`) that nothing tells them apart. At 0 and -0 the answers differ. Both entries are gone, and the 200 cases of the PR profile kill both: case 30 and case 14.
  - For that, a case that copies a zero to another position gives it mostly the other zero (`tiedNumber` in `packages/drt/src/arbitrary.ts`). In a failing case it shrinks back to the same zero, so a minimal input has -0 only where the failure needs it. The draws are the same as before; only copied zeros differ.
  - `lean/TsLean/Examples/EmittedLoops.lean` was older than the translator. It is made anew, and no proof on it changed.
- **Run on e022b26ab, exit 0:** `tsc`; `drt --profile pr` (229 of 229 functions, `pr.json` made anew: 798 cases with a -0, before 606); step 80 against its pins, steps 82 and 90; `--check` of corpus, judge, grids, tokens, loop examples, goldens and scenarios; `gen-unsupported-features` changes nothing; `check-gate-readers`; all of `packages/drt/test` with five test files of the CLI and one of translate: 57 files, 1,223 passed, 1 skipped. Hand-applied mistakes: 4 of 4 killed.
- **Run on cecdbcdac, exit 0:** `lake build TsLean TsLeanProofs TsLeanCorpus` and `TsLean.Examples`; gate parts test-lists, source-readers, source-rows. No Lean file changed after it.
- **Red until the 717 mutants run again:** step 86, and with it the gate part `static-steps` and two rows of `tests/drt-mutation-fresh.test.ts`. `mutation.json` still has the two claims that left the register. Before this repair step 86 was green with a note.
- **Not run:** whole suites, `pnpm check`, Stryker, the nightly profile. `nightly.json` was made with the old cases.
- **Flakes:** `packages/drt/test/stopped-worker.test.ts`, "aborts stays open", red once on a full machine, green alone and in the next run; the cause is not looked for.
- **Baseline-only:** no.

### 2026-12-31T00:36Z · obj-O1 · review
- **Did, by the coordinator's order:** `scripts/drt-mutation.mjs` runs a survivor again when its claim has left the register, or has come into it only now, with `--scope program` and without. A claim in other words needs no run: it changes no result.
- **With it:** `node scripts/drt-mutation.mjs --scope program --jobs 2`, exit 0: "715 result(s) of .reports/tsl/drt/mutation.json kept, 2 mutant(s) repeated (2 that survived and whose claim came into the register or left it)". `joinLabel` and `meetLabel` (`rel-flip:ge->gt:0`) are `killed`, at case 30 and case 14.
- **This ends the reds of the entry before:** `static-steps` with step 86, test-lists, source-readers, source-rows and `check-gate-readers`: exit 0. Five of the six files `tests/drt-mutation*.test.ts`, and `packages/drt/test/mutation.test.ts`: 151 of 151. The sixth, `drt-mutation-real-runs`, is not in what `vitest run` selects, and I did not run it.
- **Still old:** the other 715 results of `mutation.json` were measured before this task; `--check-fresh` says so, and the next complete run repeats them. `nightly.json` as in the entry before.
- **Not run:** whole suites, `pnpm check`, Stryker.
- **Baseline-only:** no. **Flakes:** none seen.

### 2026-12-31T00:55Z · obj-O1-rev-262 · review → done
- Reviewed: 09f863f65 on `tsl/T-P6-683`, after the two repairs. My entry of 2026-12-30T23:09Z holds for the model, the translator and the solver, which have not changed since. This one is about what came after it. **Approved.** No code of mine is on the branch.
- **Why the task came back:** the register `EQUIVALENT` said of two mutants in `apps/label-lattice.ts` (`joinLabel` and `meetLabel`, `>=` to `>`) that nothing tells them apart. With -0 as a value of its own that is false, and I had missed it in the first review. Both claims are gone, and I went through the reasons of the others and ran the eleven that speak of numbers, on the PR and the nightly profile.
- **The cases:** a zero that is copied to another place is mostly the other zero now. By `pr.json` before and after: 229 functions, 44,407 cases, the same numbers of agreeing, throwing and outside cases and the same number of each other kind, but for `aliases` (2,910 to 2,908). Cases with a -0: 606 to 790. The 798 of the author's entry is the number of the commit before (cecdbcdac).
- **The addition to `scripts/drt-mutation.mjs`** (248c617bc): a kept survivor whose claim came into the register or left it is repeated. It can hide no survivor: it only moves a result from kept to repeated, and a repeated survivor without a claim fails the run; a row holds that with a gate that sees nothing. `mutation.json` differs from the one before in these two mutants only, both `killed` now (case 30 and case 14); 715 results are listed as older.
- **drt-mutation: reviewer sampled 88 ids, 90 mutants (policy 2026-12-01), killed 76,** survived 7, outside only 5, unreachable 2, errors 0. Each survivor is in the register and survived before too; no mutant that was killed before survives. My choice, made on e0cca1bc5 before the results but for four ids that I named because I had seen them; run by obj-O1-rev-430 on 825b9a3d4, and on 09f863f65 all 90 results still have current keys. I compared the report file with the committed one.
- **The full run follows the landing.** A task that only takes claims OUT of the register may land with the sample, because that can only make the check stricter; a task that adds or widens a claim may not (coordinator, 2026-12-31, PROTOCOL §9). Not run: the other 627 mutants. obj-O1-rev-430 runs all 717 on `main` within 24 hours after the landing, after T-P6-737 too, and commits `.reports/tsl/drt/mutation.json`.
- **Ran by me on 09f863f65:** `lake build TsLean TsLeanCorpus tsl-oracle` and `TsLean.Tests.MinusZero`; 39 touched test files, 1,992 of 1,992 green; `static-steps` with step 86, `guards` and `source-readers` exit 0. `source-rows`: 79 of 80, one row of `tests/affected-tests.test.ts` passed its 120 s on a full machine; alone it is green.
- **By the author, not repeated:** `drt --profile pr`, steps 80, 82 and 90, the generators' `--check`, all of `packages/drt/test`, the proofs, the 4 hand-applied mistakes. `nightly.json` is still made with the old cases.
- Whole suites: in the gate.

### 2026-12-31T02:24Z · obj-O1 · reds of the landing
- **Based on:** 04fdb5040, the stack of landing place 1, whose gate found the reds. No behaviour of the program changed here: tests, fixtures, one census file, two specs, and a block that leaves the Lean library.
- **`library` (step 51):** the block at the end of `TsLean.Tests.MinusZero` ran meta code in the library (`run_meta`), which `check-lean-axioms` forbids. The rule stays. The count is now `packages/translate/test/minus-zero-census.test.ts`: Lean reads the built library and names each function that takes a number and has no theorem that names it; fewer than 130 functions is red too. Three functions made in the test without such a theorem have to be named, one with the numbers only inside a list of options. The test builds the library first, so an old or missing build is made or is red. A change of `lean/TsLean/` asks for it in the gate through `translate-suite`. `check-lean-axioms.mjs TsLean` ran to its end: clean, no second finding.
- **Why nobody had run step 51:** my entries name `lake build` of the library, which was green, and the four parts of the gate that need no build. `library` is not one of them, and I wrote "whole suites: not run" and not that this check was missing. The review took over the same list.
- **`analyze-declared-values`, `report-size`:** the solver picks another model. Asked for the old and for the new value, the query is satisfiable with both, before and with this task, so the set of models did not lose or win one of them. The constructor for -0 alone moves two of the three, and the operators that go through `plain` and `signed` move the third. Each new value is allowed and breaks the claim in Node: `Infinity >= 100` and not `<= 5`; `-Infinity >= 1` is false, and that `requires` is not read; `other(6)` is -1. The rows ask for that property now. `farWrong` has another program: only `new Far(100)` is allowed and breaks its claim, whatever the solver answers, so the row still says that the bound is tried.
- **`report-size`, one limit moved; a user sees this, his report can grow:** the report of thirty functions with a record of 1,024 leaves has 3.5 million characters and not 3.0; the limit is 4 and was 3. The model had NaN at every leaf in one of the two rows of a function. It has one value at the leaf that is read and another at the rest now, so there are two shared chains and not one (measured on both trees: an input of 8,415 characters against 2,767; not shared it would have 1.1 million). The line stood behind the first red line, so the gate had not shown it.
- **`function-parameter-determinism`:** the pattern had the old list of values.
- **`expression-chain-depth`:** the row changed. `case 0` asks `x == int 0 || x == negZero`, since `switch (-0)` takes `case 0` in Node. No number for the depth or the budget moved.
- **`mutation-expr-s03`, `mutation-expr-s06`, `mutation-expr-s07`, `option-truthiness-if`:** the rows changed, each by the one arm `| TsLean.JsNum.negZero => false` in the truth test of a number. -0 is falsy in Node. Without the arm the last one, `_ => true`, would take it. Nothing in them was refused before.
- **`constant-initialiser-17`; a user sees this:** a constant such as `1 / 0` was refused (TSL-E502) and has a value now. `1 / 0` (Infinity) and, new, `1 / -0` (-Infinity) are asked of Node by name, and the module with both elaborates in real Lean with Node's values. Nothing gives the reason "division by zero" any more, and the translator has no such text.
- **`constant-initialiser-17` (`COND_LAZY`, `COND_TAKEN`) and `typeof-value-in-constants` (`BROKEN`, `NEEDLESS_NUM`):** the fixtures changed, and the four verdicts are those of before. They show that a branch that is not taken does not run, and that a taken one that leaves the model is refused. `1 / 0` shows neither any more, so the branch has a sum with a fraction, which Lean still rejects.
- **`generality-census`:** semver `format` has 167 own cases and not 165. A copied zero is mostly the other zero, so the drawn cases 480 and 403 are no longer `0.0.0` and `0.0.1` (with empty lists), which the library's own tests call. The two calls count as own cases again. Shown by drawing the cases with and without `tiedNumber`.
- **Left for T-P6-716:** the comment at the top of `packages/front/src/external-reads.ts` still says that the sign of a zero stops a run, and that `f(0) - f(-0)` is 0 in Lean.
- **Six more fixtures in `requests/translate/name-capture.json`:** that test reads every fixture folder of the translator, and its list was last written with T-P6-687. The six came later, with T-P6-273, 333, 336, 722, 732 and 742. Making the recording again wrote them down; their programs were recorded already.
- **Run by me on 4c12b1645's content (the stack on 04fdb5040), all green:** `check-lean-axioms.mjs TsLean`; minus-zero-census 1; analyze-declared-values 10; report-size 10 of 10; function-parameter-determinism, instance-names and expression-chain-depth 74; constant-initialiser-17 and typeof-value-in-constants 17; name-capture and model-run 59; mutation-expr-s03, -s06, -s07, option-truthiness-if, every-test-is-a-boolean and union-logical-if-decidable 147; `tsc`; `check-test-types`; `record-tsir --check` (577 recordings).
- **Mistakes by hand, three, each killed:** the bound is not tried (analyze-declared-values); a theorem is missing, and a theorem is about another function (both name `TsLean.JsNum.isInteger`). A first form of the last one did not compile, so I took another theorem that nothing else uses.
- **The wide run** is the gate of landing place 1 on 930019bbd, this stack on the main that has T-P6-754, `features/` included. I started one on 4c12b1645; it refused, since main had moved, and I did not run the same again beside that gate.
- **Not run by me:** `library` as a gate check, step 88, `features/`, `check-gate-readers`: they belong to that gate. The census file was made by `tsl-census.mjs --corpus generality`.
- **Baseline-only:** no. **Flakes:** none seen.

### 2026-12-31T02:55Z · obj-O1-rev-262 · reds of the landing: review, approved; done

- **Approved:** 930019bbd with the entry of 7a69be675. The `done` of 00:55Z was too early: `library` had not run, and I did not ask for it. This entry takes its place.
- **Kind of change:** wide (PROTOCOL §9.2). The whole run is the gate of landing place 1 on 930019bbd: green on 2026-12-31, exit 0, all 30 checks, by the word of ab0b6d688e5b7ff60. Test files run and reused: `cli` 65 and 42, `translate` 22 and 407 with `minus-zero-census` run, `front` 11 and 358, `drt` 5 and 46, `tsir` 0 and 61, `smt` 0 and 23, the scripts 62 and 44, `features` 12 and 3. `library`, `generality-census` (step 88), `throw-free`, `drt-mutation` and `gate-readers` (1,235 of 1,235) are green. `analyze-lean-replay` was red once, while its Lean build waited for the one of `library`, and green in the run alone, 38 of 38. After `cli-suite` the queue wrote that the worktree had changed during the run and kept no record of it; the tracked files are unchanged, and what it saw is not known.
- **Read:** the whole difference from 04fdb5040. No file of `packages/*/src` changed. `check-lean-axioms.mjs` is as it was; the census of the functions without a theorem left the library and keeps its rule, apart from `JsNum.fold` and `Unknown.fold`, the tools of the theorems themselves.
- **Each changed row** says what Node does with -0 (`case 0`, the truth tests), or asks for the property and not for the value that the solver happens to take. `farWrong` leaves only 100 as an allowed input that breaks its promise.
- **The limit in `report-size`, 3 to 4 million characters: accepted.** The row is there to catch an input whose equal parts are not shared. One such input has 1.1 million, and the report has two for each of thirty rows.
- **Seen by a user:** `1 / 0` in a constant is emitted as Infinity, where it was refused. I had checked that text on 1,500 random constants: 1,023 are emitted, and each of them has Node's value in Lean. The report of `analyze` can grow.
- **`check-gate-readers.mjs --any` on 7a69be675:** exit 0, run by me and by the author after his entry was written; 1,224 of 1,235 test files had a record that counts at that moment, while the gate still ran.
- **Mistakes by hand:** three by the author, each killed. None by me.
- **After the landing:** the mutants of T-P6-717 that the change of the library calls for run on `main` within 24 h, by a868d9042a7000864 (§9).

### 2026-12-31T03:24Z · obj-O1-rev-262 · correction of my last entry
- "The mutants of T-P6-717" is wrong there: 717 is the number of the DRT mutants, and T-P6-717 is another task. All 717 run on `main` once, by a868d9042a7000864, when T-P6-627 is on `main` too, or from 15:57 on 2026-12-31 without it.
