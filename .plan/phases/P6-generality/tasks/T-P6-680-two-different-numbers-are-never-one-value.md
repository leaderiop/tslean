---
id: T-P6-680
title: "Two different numbers are never one value in a theorem: a fraction carries its value, and 0 and -0 are not silently equal"
phase: P6
lane: lean
status: done
owner: obj-O1
claimed_at: 2026-12-30T01:19Z
size: L
priority: critical-path
depends_on: [T-P6-293, T-P6-694]
human_gate: null
touches:
  - "lean/TsLean/Num.lean"
  - "spec/components/006-jsnum-semantics.md"
  - "spec/changes/CCR-EL-680.md"
  - "spec/decisions/019-binary64-numbers.md"
  - "spec/components/013-tsl-report.md"
  - "packages/translate/src/print.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/test/**"
  - "packages/tsir/src/value.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/handed.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/**"
  - "packages/cli/src/assumption-families.ts"
  - "packages/cli/src/claims.ts"
  - "packages/cli/test/**"
  - "lean/TsLean/Array.lean"
  - "lean/TsLean/Examples/EmittedLoopProofs.lean"
  - "lean/TsLean/External.lean"
  - "lean/TsLean/Global.lean"
  - "lean/TsLean/Lib/Date.lean"
  - "lean/TsLean/Lib/DateZone.lean"
  - "lean/TsLean/Lib/Json.lean"
  - "lean/TsLean/Oracle.lean"
  - "lean/TsLean/Spec.lean"
  - "lean/TsLean/String.lean"
  - "lean/TsLean/Value.lean"
  - "proof/TsLeanProofs/DecisionFold.lean"
  - "proof/TsLeanProofs/FieldPathShape.lean"
  - "proof/TsLeanProofs/Generality/A/SemverProofs.lean"
  - "proof/TsLeanProofs/Generality/B/TempoProofs.lean"
  - "proof/TsLeanProofs/JsonDepthGuard.lean"
  - "proof/TsLeanProofs/LabelLattice.lean"
  - "proof/TsLeanProofs/PredicateAgreement.lean"
  - "proof/TsLeanProofs/PredicateTree.lean"
  - "proof/TsLeanProofs/SchemaStructWidening.lean"
  - "proof/TsLeanProofs/SecurityLabel.lean"
  - "lean/TsLean/Tests/Array.lean"
  - "lean/TsLean/Tests/DateZone.lean"
  - "lean/TsLean/Tests/Facade.lean"
  - "lean/TsLean/Tests/GridArray.lean"
  - "lean/TsLean/Tests/GridCollections.lean"
  - "lean/TsLean/Tests/GridDate.lean"
  - "lean/TsLean/Tests/GridDateObjects.lean"
  - "lean/TsLean/Tests/GridDateZones.lean"
  - "lean/TsLean/Tests/GridGlobals.lean"
  - "lean/TsLean/Tests/GridNum.lean"
  - "lean/TsLean/Tests/GridString.lean"
  - "lean/TsLean/Tests/IndexSemantics.lean"
  - "lean/TsLean/Tests/MathCallee.lean"
  - "lean/TsLean/Tests/Oracle.lean"
  - "lean/TsLean/Tests/Unknown.lean"
  - "lean/TsLean/Tests/Value.lean"
  - "proof/TsLeanProofs/MatcherEval.lean"
  - "proof/TsLeanProofs/NumberGuardErasure.lean"
  - "scripts/grids/array.mjs"
  - "scripts/grids/collections.mjs"
  - "scripts/grids/date-objects.mjs"
  - "scripts/grids/date-zones.mjs"
  - "scripts/grids/date.mjs"
  - "scripts/grids/globals.mjs"
  - "scripts/grids/num-boundary.mjs"
  - "scripts/grids/num.mjs"
  - "scripts/grids/relational.mjs"
  - "scripts/grids/string.mjs"
  - "packages/translate/src/model-run/library/arrays.ts"
  - "packages/translate/src/model-run/library/globals.ts"
  - "packages/translate/src/model-run/library/keyed.ts"
  - "packages/translate/src/model-run/library/texts.ts"
  - "packages/translate/src/model-run/number-text.ts"
  - "packages/translate/src/model-run/numbers.ts"
  - "packages/translate/src/model-run/values.ts"
  - "docs/cli.md"
  - "docs/getting-started.md"
  - "fixtures/golden/tsir/apps__class-service-port.tsir.json"
  - "fixtures/golden/tsir/apps__payment-port.tsir.json"
  - "fixtures/golden/tsir/apps__service-port.tsir.json"
  - "fixtures/golden/tsir/apps__signature-history.tsir.json"
  - "lean/TsLean/Tests.lean"
  - "lean/TsLean/Tests/GridFraction.lean"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/lean/introspect.ts"
  - "packages/cli/src/lean/zeros.ts"
  - "packages/cli/src/model-stops.ts"
  - "packages/cli/src/theorem-words.ts"
  - "packages/front/src/external-reads.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/function-parameter-determinism.test.ts"
  - "packages/translate/src/builders.ts"
  - "packages/translate/src/emission.ts"
  - "packages/translate/src/expr/eq.ts"
  - "packages/translate/src/expr/lib-const.ts"
  - "packages/translate/src/expr/str-concat.ts"
  - "packages/translate/src/expr/truthiness.ts"
  - "packages/translate/src/externals.ts"
  - "packages/translate/src/facade.ts"
  - "packages/tsir/src/builtins/external-operands.ts"
  - "packages/tsir/src/index.ts"
  - "packages/tsir/src/merged-values.ts"
  - "packages/tsir/test/value-cases.ts"
  - "packages/tsir/test/value.codec.test.ts"
  - "packages/tsir/test/value.golden.json"
  - "packages/tsir/test/value.property.test.ts"
  - "scripts/grids/fraction.mjs"
  - "scripts/lib/fraction-literal.mjs"
  - "scripts/test262-subset.mjs"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/components/014-jsarray-semantics.md"
  - "spec/components/015-jscollections-semantics.md"
  - "lean/TsLeanJudge.lean"
  - "packages/cli/src/lean/judge-built.ts"
  - "lean/TsLean/Map.lean"
  - "lean/TsLean/Set.lean"
  - "lean/TsLean/Tests/Carries.lean"
  - "packages/translate/src/expr/rel.ts"
  - "packages/translate/src/model-run/stops.ts"
  - "scripts/check-lean-seam.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "spec/components/007-ownership-tier1.md"
  - "vitest.config.ts"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
kpis: [TSL-S1]
adrs: [ADR-EL-008, ADR-EL-019]
evidence: []
ccr: CCR-EL-680
---

# T-P6-680 — Two different numbers are one value in a theorem

> **Filed and claimed 2026-12-30 under PROTOCOL §16** (O1) by obj-O1 on the coordinator's order; found by a16a6959638695214 while it reviewed T-P6-311.

## Goal
No theorem is PROVEN in silence because the model holds two different JavaScript numbers as one value.

## Why
**Three false PROVENs**, `ts-lean verify` on 593cde2a1:

```ts
export const same = (x: number): number => (Number.isFinite(x) ? (Number.isInteger(x) ? x : 0.5) : x)
export const tenth = (): number => 0.1
export const fifth = (): number => 0.2
export const zero = (): number => 0
export const minus = (): number => -0
```

- `A.tenth = A.fifth` by `rfl`: every fraction is `JsNum.frac`
- `∀ x, A.same x = pure x` by cases: Node gives `same(0.25)` = 0.5
- `A.zero = A.minus` by `rfl`: `-0` is folded into `int 0`; `Object.is` and `1 / x` tell them apart

T-P6-293 closed this for the arguments of externals only.

## Instructions
1. **First question, answered here before anything is built:** can the value itself be repaired without the arithmetic of T-P11? A fraction, a number outside the exact range and `-0` carry their identity, so that two different ones are never provably equal, and arithmetic on them stays refused as today. With measurements: Lean text, proofs that break, goldens, build time, and which of T-P11-02 to 05 it takes over or prepares.
2. If a part is not feasible here: a theorem whose statement compares values that can hold such a number has a named condition, exactly where it applies, and the root goes to T-P11 with a higher priority.
3. The number stands also inside a field, a list, a map, an `unknown`, a thrown value and a text; the claim can hide behind a definition or a lemma, be an inequality, or have the equality as its premise.
4. Name the other values that the model merges (lone surrogates, functions, symbols, `Unknown.other`, objects by identity, the order of keys, an own key that holds `undefined`). Only name them.

## Answer to instruction 1 (2026-12-30): yes, the value itself can be repaired
Two trials on d6d98477e, each a branch that is not for main. A: `tsl/O1-number-identity` (77a256ec7), `frac` carries its `Float`. B: `tsl/O1-zero-trial` (f8532b96d), A and a constructor `negZero`. Lean 4.34 decides equality of `Float`: `0.1 ≠ 0.2` by `decide`, `Float.ofInt 1 / Float.ofInt 10 = 0.1` by `decide +kernel`, axioms `propext`, `Classical.choice`, `Quot.sound` only. Five literals gave Node's bits. A decimal with a large exponent (`5.5e-300`) is too heavy for `decide`, so the text must hold the bits (`Float.ofBits`).

| | A: fractions | B: fractions and -0 |
|---|---|---|
| Hand-written library, changed lines | 73 in 12 files | about 240 in 14 files |
| Corpus (generated Lean) | builds unchanged | builds unchanged |
| Proof modules that no longer build | 10 | 11, and two of the examples |
| Why | the statement or proof names `.frac` | the same, and `-0` as a case |
| Conditions that lemmas gain | none | `*`, `/`, `%`, unary `-`, `Math.floor(a / b)`, `Math.trunc(a / b)` need "the result is not -0"; `+` and `-` do not |

- In A a script with four patterns repaired 6 of the 10 modules; the errors left in the other 4 are of the same kind. No theorem was found that A makes false. In B the 11 modules are **not** repaired, so their cost is not known.
- One theorem of `FieldPathShape` is false in Node today: it says that two different numbers are ordered one way or the other, and 0 and -0 are not.
- Whole numbers beyond 2^53 already carry their exact value.
- **Not measured:** the proofs of the three generality libraries (`proof/TsLeanProofs/Generality`: Semver and Tempo name `.frac`), the generated grids (about 2000 lines name `.frac`; the generators must write values), goldens, the DRT, and the build time (the runs built different numbers of modules under other load, so the times say nothing).
- **The danger of B:** a row `| _ => …` takes -0 without an error of Lean. `xs[-0]` became `undefined` in the trial until its row was written. Each catch-all row on a number must be read, and the grids need -0 in every place.
- **Open in A:** `frac 1.0` and `frac nan` can be written and are no JavaScript fraction. A claim "for all" only gets stronger; a claim "there is" could use one. Either the constructor carries the proof that its value is a fraction, or `verify` names it.

**Outside of Lean:** the writer of number literals (`print.ts`), the literal and value codecs, the wire form of a fraction from Lean (bits in the place of `""`), the comparison and the digest of the DRT, and the interpreter of the model (`model-run/values.ts`). The SMT encoding holds exact fractions already; its zeros need a look.

**T-P11:** arithmetic on fractions stays refused. A does the carrier of T-P11-05 for fractions, and its instruction 3 (the DRT compares bits). B does the conditions of T-P11-03 instruction 1. Both together are the narrower form that ADR-EL-019 names as its fallback, so the ADR needs an amendment. T-P11-02 (operators) and T-P11-04 (trial of doubles for whole numbers) stay.

**Proposal:** A now, as this task: it closes two of the three programs. B next, as a task of its own with the row-by-row review, and until then the named condition of instruction 2 for 0 and -0.

## Decided by the coordinator, 2026-12-30
1. This task is A, the fractions. B, `-0` as a value, is T-P6-683, directly behind it.
2. Until T-P6-683 lands, a claim that can hold 0 or -0 carries the named condition that the two count as equal, exactly where it applies. The false theorem of `FieldPathShape` is named by it.
3. `frac 1.0` must be impossible by the type (a proof field or a normal form), unless the measured build time forbids it; then that is said here.
4. Numbers beyond 2^53, the infinities and NaN: two different ones are never provably equal, with a row for each. The value is that of the double that the literal rounds to, compared with Node over random literals. `0.1 + 0.2` stays refused.
5. A proof of a user that names `.frac` breaks: a line in the release notes, and a lemma that makes the usual cases short.
6. Measured before the review: the Semver and Tempo proofs, the grids, the goldens, the DRT and the build time. The DRT compares fractions by value.
7. The amendment of ADR-EL-019 belongs here.

## Acceptance criteria
- [x] The answer to instruction 1 stands here with its measurements
- [x] Two literals that are different doubles are never provably equal, and two that round to one double are equal: `0.1` and `0.1000000000000000055`, `5e-324`, `1e999`, `9007199254740993`, and random literals beside Node
- [x] No value of the model is a fraction with an integral, infinite or NaN payload
- [x] The DRT finds a planted model that answers another fraction
- [x] Each program above, and one for each place of instruction 3: no silent PROVEN; red before the change
- [x] Hand-applied mutants of each changed rule are killed
- [x] `MERGED_VALUES` has the two values that the review of T-P6-694 found: how often a function that is handed over calls another one, and how often and in which order it reads what it is given. Each has its row in Node and in Lean; EL-COMP-013 no longer names them as missing
- [x] The words of the numbers entry are agreed with the author of T-P6-311
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
Arithmetic on fractions (T-P11-02 to T-P11-05), and `-0` as a value (T-P6-683).

## Handoff log

### 2026-12-30T18:31Z · obj-O1 · claimed → review
- Did: `JsNum.frac` holds the number, `±(2 · half + 1) / 2 ^ (scale + 1)` (`lean/TsLean/Num.lean`); the writer of literals, the codecs, the interpreter of the model, the comparison and the digest of the DRT follow it. The boundary `zeros` (`packages/cli/src/lean/zeros.ts`) names each theorem that says something of a number which 0 and -0 share. `MERGED_VALUES` loses two fractions and gains how often a function calls another one, and how often and in which order it reads what it is given.
- What the random rows cover: before this task's grid, 5,974 quotients and decimals, positive only, quotients of whole numbers up to 2^53, decimals down to an exponent of 339. They did not cover subnormal numbers as such, ties to even, the largest fraction and negative numbers. `GridFraction` has fixed rows for these, each with both signs, and its random rows too. The reviewer's own fuzz: 25,997 ratios and 5,997 texts, none wrong.
- What the type still allows: a fraction with more than 53 bits, or below the last place of a double. No operation gives one. A theorem that there is such a number could use one (EL-COMP-006 §1).
- The rule of `zeros`: a value that can hold a number and stands in the statement, with its definitions unfolded, gives the boundary, unless what is done with it is known to treat 0 and -0 alike (EL-COMP-013). It can come without a need, as for `AsInt (run three) = 3`. Counted: 242 of 956 theorems of the corpus, 14 of 27 of Semver, 42 of 83 of Tempo; with the first rule, which missed 11 of 18 statements of the reviewer, the corpus had 208. A form between the two, 0b728e453, had 248: it took each function that may throw any value for a part of the codec, and six theorems that say nothing of a number had the boundary.
- Why a function of the program shows the sign of no zero without a word in the report. JavaScript shows it in five ways only (1,399 cases of the reviewer in Node):
  - a number divided by a zero, also as `Math.floor(a / b)` and `Math.trunc(a / b)`: the model stops with `signOfZero`; `0 / 0` is NaN for both zeros
  - a zero to a negative odd power: stops with `signOfZero`
  - `Math.atan2` and `toLocaleString`, which are externals: the call reads its operand with `External.signed`, which stops at a zero
  - `Object.is`: refused, TSL-E207
  - A theorem about a function that can stop has `model-fault`, and `stop-unseen` where the statement does not rule the stop out.
  - `Math.sign`, `Math.min`, `Math.max`, `Math.round`, `%` and `*` can give -0 where the model gives `int 0`. They hand the zero on, and each of the ways above then stops; a claim about the answer itself has `zeros`.
  - A function that the caller hands in is told by `a:function-input` not to tell the two apart. A package function: the same entry of its external.
- NaN: one constructor, equal to itself in Lean as for `Object.is`; `===` on it is false. The infinities: two constructors. Whole numbers from 2^53: exact, as before. Each has its row.
- Build time (processor time of the user, clean): TsLean 24.1 s, corpus 27.6 s, proofs 64.6 s; the base 36.4 s, 27.7 s, 60.0 s under more load. No clear increase. Measured on d061441fc, before `TsLean.Tests.Carries` and before the move onto main.
- For T-P6-311: two rows of `packages/cli/test/assumption-texts.test.ts` (0.25 beside 0.5) become rows with 0 and -0; who lands second turns them.
- For T-P6-683: a lemma for each function of the library, that it does with -0 what it does with 0 but for the sign of its answer, makes a catch-all row that forgets -0 an error of the build. That is safer than reading alone.
- Texts that were wrong or are now, corrected: `Map.lean`, `Set.lean`, `Array.lean`, `String.lean`, `Num.lean`, `Value.lean`, `Oracle.lean`, `External.lean`, `Lib/Date.lean`, `Examples/EmittedLoopProofs.lean`, `expr/rel.ts`, `model-run/stops.ts` with its tests, EL-COMP-006, 007, 012, 013, 014, 015.
- `scripts/check-lean-seam.mjs` has one line more: the judge door may load `zeros.ts`.
- Moved onto 80e1eaa31 as one source commit. Six conflicts: `docs/getting-started.md` (both paragraphs), `external-reads.ts` (imports of main, my comment), `check-lean-seam.mjs` (the lists of main and `zeros.ts`), `DecisionFold.lean`, `PredicateAgreement.lean`, `MatcherEval.lean` (the form of main by field names, my values). The commits before the move: branch `tsl/O1-680-before-main`, 2952ee286.
- Acceptance, on 63bf99bc7 or on the same content before its commit: `tsc`, `lake build` of the library, its tests and examples, the corpus, its oracle, the proofs and the judge: exit 0. `gen-lean-grids.mjs --check`, `gen-tsir-goldens.mjs`, `record-tsir.mjs --all`, `lean-scenarios.mjs --write`: exit 0. `drt --profile pr`: exit 0, 229 of 229 functions, 44,407 cases. `verify --gate`: exit 0, verdict pass. Step 89 (Semver, Tempo): exit 0. `gate.mjs --only` static-steps, test-lists, source-readers, source-rows: green.
- Tests on 63bf99bc7: the 53 files that the change or the six conflicts touch; vitest ran 52 (`tests/mutation-ledger.test.ts` is left out by its configuration), 1,887 passed, exit 0. The reviewer's 28 statements about zeros: the 20 of proofs3 and the three `c_` of proofs4 have `zeros`, the other five have `stop-unseen`.
- **Whole suites: in the gate.** No whole suite ran on this head. Before the move: the 109 files of `packages/drt` and `packages/tsir` that read what this task changes, 3,717 passed, on 2952ee286; the 83 of `packages/front` and `tests`, and the 46 of `packages/cli`, on 0b728e453, with 22 red tests in three files, all repaired and green since. The files of `packages/translate` ran to their end on no head but for those among the 53.
- The files of `packages/cli/test` that read what this task changes, on 0b728e453: `analyze-class-objects`, `analyze`, `claims`, `compiled-fixpoint`, `counted-assumption-owner`, `cross-module-ref`, `dates-against-node`, `drt-blind-spots`, `drt-gate`, `drt-nothing-compared`, `drt-primitive-unions`, `drt`, `function-input-register`, `gave-up`, `kept-library`, `lean-audit`, `lean-comparison`, `lean-compiled-files`, `lean-judge-build`, `lean-scenarios`, `libraries-against-node`, `library-takes-no-part-cli`, `locate-quoted-name`, `merged-values`, `model-stops-join`, `model-stops`, `module-isolation`, `oracle-is-what-its-build-made`, `proven-limits`, `proven-needs-every-step`, `reliance-id-collision`, `replay-target`, `report-size`, `report`, `report-wide`, `schema-domain-report`, `smt-differential`, `statement-assumptions`, `theorem-notes-on-screen`, `two-numbers`, `verdict`, `verify-matcher-deps`, `verify-project`, `verify-shipped-build`, `verify`, `walled-build`.
- Tree: ea1bafe526d54b2d5ff1835d9a818e3b359bc5fe of 3f19ef00e, base 80e1eaa31. After 63bf99bc7 only `two-numbers.test.ts` changed, by three rows and the definition `ByRec`: 108 tests, green on 3f19ef00e. The commits of this entry change the task file only.
- Baseline-only: no
- Probes: 53 hand-applied mutants, 47 in TypeScript and 6 in Lean: **50 killed**, 3 change no answer.
  - Lean, the rounding in `Num.lean`: 6 killed, by the library or by `GridFraction`.
  - Fractions in TypeScript (`value.ts`, `model-run`, `handed.ts`, `print.ts`): 12 killed, by rows of the value, model-run, handed and codec-block tests.
  - `merged-values.ts`, `external-reads.ts`: 2 killed, by `merged-values.test.ts`.
  - The rule of `zeros` (`zeros.ts`, `verify.ts`, `theorem-words.ts`): 30 killed, each by a row of `two-numbers.test.ts` with another answer.
  - No answer changes: `z-type` (`shows` begins with the same question), `z-tag-holds` (`TslValue` holds a `JsNum` through `JsKey`), `z-proj` (`given` asks `asks` first).
  - Three survived at first and got a row: `shown_first_beside_an_open_call`, `the_recursor_of_the_tag`, `own_equality_in_a_list`. The code was right in each case.
  - Two kills were not counted, because the mutant broke the Lean text; the mutants ran again in a valid form and were killed.
- Regenerated artifacts: four goldens, 85 recordings, ten scenarios, the DRT record, the verify report and its digest, the grids, `TsLeanJudge.lean` and `judge-built.ts`; each by its script, none by hand.
- Flakes: none seen.
- Evidence: `.reports/tsl/drt/pr.json`, `.reports/tsl/verify/report.json`, 63bf99bc7
- Deviations: 1. `mutation-ledger.test.ts` as said above.
- Open: T-P6-683 (-0 as a value, takes `zeros.ts` away), T-P6-716 (what the screen says of the merged values).
- Next: a function of Lean that only passes a value on gets into `carries` with a theorem in `TsLean.Tests.Carries`; `zeros-carries.test.ts` holds the two lists together.

### 2026-12-30T19:10Z · obj-O1-rev-430 · review → done (head 054ef6ce2)
- **Did:** approved, no finding is open. My attacks on the earlier heads are answered: literals, the rule of `zeros`, the ways in which a program can show the sign of a zero.
- **Acceptance:** all criteria but `pnpm check` are met. Whole suites: in the gate.
- **Tree:** ea1bafe526d54b2d5ff1835d9a818e3b359bc5fe of 3f19ef00e, the last commit that is not of the task file alone; 054ef6ce2 adds the corrected handoff.
- **Probes:** my statements about zeros give the same answers on 63bf99bc7 as on 2952ee286, before the move onto main. Of my 78 own rows 76 are green; the two others, `q_to_int_three` and `q_json`, get the boundary without need, which is the safe side and accepted. Own fuzz of literals beside Node on an earlier head: 25,997 ratios and 5,997 texts, none wrong.
- **Commands:** on 63bf99bc7, 18 files of guards and neighbours: 2,455 passed. On 8b96305fb `lower-panic-fixtures`, `deep-types-cost`, `construct-coverage` and `zeros-carries`: 280 passed. On 3f19ef00e `two-numbers`: 108 passed; the static steps passed; `check-gate-readers.mjs --any --since 0` ok, 1,178 of 1,218 test files with a record that counts. After 63bf99bc7 only `two-numbers.test.ts` and the task file changed.
- **By the author, not repeated by me:** the 53 mutants, 50 killed and 3 that change no answer. I read why for these three (`z-type`, `z-tag-holds`, `z-proj`) and agree. The builds, `drt --profile pr`, `verify --gate`, step 89, the 53 touched test files and the gate's `source-readers`, `source-rows` and `test-lists`, all on 63bf99bc7 or its content.
- **Not run by me:** the generators, the DRT, whole suites, any mutant.
- **Limits:** `zeros` can come without a need. `-0` is no value of the model until T-P6-683, which takes this rule away. On the join, two rows of `packages/cli/test/assumption-texts.test.ts` (0.25 beside 0.5, from T-P6-311) must become rows with 0 and -0.
- **Recordings, regenerated artifacts, flakes, baseline-only:** as the author's entry lists them, made by their scripts; they are made again on the joined head. No flake seen. Not baseline-only.
- **Valid for:** 054ef6ce2, and a move of it whose range-diff shows only equal commits.

### 2026-12-30T22:10Z · obj-O1 · repair after `done`, for the gate of round 3 (37ea25a71)
- **Red:** `throw-free` share 5, `shared-types/cycle/b.ts#tailAt`: Node 6e-323, "maximum recursion depth has been reached". The number has no part in it.
- **Cause:** Lean limits how many different constants one definition holds. Measured with a flat list in one definition, to within 50: **about 1250 different fractions, about 1550 different integers**, about 2550 texts. Above that comes **a loud Lean error, never a wrong value**. The limit is the same for fractions with a small and with a large exponent. Before this task all fractions were one constant, so a value could hold any number of them. The argument of the red call has 222 different fractions, 202 integers and 931 texts.
- **What excludes the size of the number:** the same call with every fraction at scale 1073 passes; with small integers in place of all fractions it fails. The literal of 6e-323 passes at the default limit in `==`, `=`, `#guard`, `rfl`, `decide`, `simp`, `cases` and a `match` pattern. `JsNum.ofScaled` takes at most 53 steps for a double, since it halves a numerator below 2^53; that is read, not measured.
- **Did:** tests only. `valuePrinter` has the option `later`: after 256 numbers and texts each further part of a value is a function of its own. `throw-free.ts` alone sets it, so every other text stays as it was. No limit is raised. One value typed `unknown` is not divided.
- **Rows:** `value-printer.test.ts`, 1,728 different fractions with 5e-324, 6e-323, 2.2250738585072014e-308 and 1.7976931348623157e+308 among them, divided (passes) and in one piece (Lean's error). `throw-free-compared.test.ts`, the red call itself; it is red without the repair.
- **Commands:** `tsc` exit 0; the two files and `value-printer-guard`: 95 passed; all functions of the failing program, fresh: no fault, `tailAt` 5 of 5 equal.
- **Not run here:** the whole shares of `throw-free`; landing place 2 runs them on the joined tree.
- **A user can meet the limit** with one very large constant or expression. It was there before for integers; for fractions it is new. It gets a task of its own.
