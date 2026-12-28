---
id: T-P6-412
title: "A function that takes or returns an `unknown` value is never compared with Node: the value has no form on the wire"
phase: P6
lane: drt
status: done
owner: obj-O9
claimed_at: 2026-12-27T19:15Z
size: L
priority: critical-path
depends_on: [T-P6-411]
human_gate: null
touches:
  - ".reports/tsl/drt/ceilings.json"
  - ".reports/tsl/drt/divergences.json"
  - ".reports/tsl/drt/mutation.json"
  - ".reports/tsl/drt/nightly.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - "lean/TsLean/Oracle.lean"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/test/drt-gate.test.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/arbitrary.test.ts"
  - "packages/drt/test/unknown-values.test.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/no-codec-agreement.test.ts"
  - "packages/translate/test/oracle-parity-end-to-end.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/unknown-codec.test.ts"
  - "packages/translate/test/unknown-holder-loop.test.ts"
  - "packages/translate/test/unknown-passthrough-params.test.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/spread-calls.test.ts"
  - "packages/tsir/test/unknown-value.test.ts"
  - "scripts/drt-mutation.mjs"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-drt-encoding.md"
  - "tests/drt-mutation-survivors.test.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: ["deaaed862", ".reports/tsl/drt/"]
ccr: CCR-EL-455
---

# T-P6-412 — `unknown` on the wire

> **Filed 2026-12-27T18:33Z under PROTOCOL §16** by obj-O9, on the coordinator's order. Case of O4; O9 names it too.

## Goal
Every exported function that takes or returns an `unknown` value is compared with Node.

## Why
31 exported functions of 10 corpus modules are not run, all for the reason `UNKNOWN_NO_CODEC` in `packages/translate/src/codec.ts`, and all 171 mutants that are not compared are theirs. The model `TsLean.Unknown` is an ordinary data type and can run. The refusal says that the wire has no `null`; it has one since T-P6-56. T-P6-314 needs this too.

## Read first
- `TsLean.Unknown` in `lean/TsLean/Value.lean`, with `getProp`: a key that is not there is a model failure
- `encodeUntypedAt` in `packages/tsir/src/value.ts`, EL-COMP-009 §1, §7.3 and §8.7
- The line about a thrown dictionary under O1 in `.plan/OBJECTIVES.md`

## Instructions
1. Encode and decode `Unknown` in Lean and in TypeScript. A value of `Unknown.other` (a function, a symbol, a bigint, a `Date`, a `Map`, a class instance) has no form: name it in the report.
2. The generator draws what a caller may pass and the wire can carry: also `undefined`, NaN, the infinities, -0, empty and nested lists and objects, and keys such as `__proto__` and `constructor`. It draws keys and paths of the same case from the value, so that most reads find their key.
3. No case holds one object twice; the encoding keeps the key order that JavaScript gives.
4. A divergence is a false result: to the coordinator at once, with a smallest program.
5. Lower the ceilings of T-P6-411 in the same commit.

## Acceptance criteria
- [x] The three new test files → exit 0, red before the change
- [x] Each of the 31 functions runs, or its remaining reason is named
- [x] Each of the 171 mutants has a verdict from compared cases, or the reason is named; the share of cases outside the model per function is in the handoff
- [x] A row for each kind of value in item 2, in both directions
- [x] Hand-applied mutants of each new branch are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Reading `unknown` values in more programs: T-P13-03.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T20:48Z · obj-O9 · claimed → review
- Did: a value typed `unknown` has a form on the wire (`packages/tsir/src/value.ts`, `packages/translate/src/codec.ts`, `lean/TsLean/Oracle.lean`); what has no form (a function, a symbol, a bigint, a `Date`, a `Map`, a class instance, an object with another prototype) is refused by name. The generator (`packages/drt/src/arbitrary.ts`) draws such values and takes keys and paths of the same case from them. Two mutants of the model were added (`unknown-includes-no-nan`, `unknown-includes-nullish`), 28 equivalence claims, specs 008 and 009 (CCR-EL-455).
- **Owed before a phase exit: one complete run of `scripts/drt-mutation.mjs`.** `.reports/tsl/drt/mutation.json` is not from one run. 474 of its 602 results are older than the last change of the generator. They were kept, not repeated, and this entry does not claim that they still hold. Run again under the last generator: 94 results and the 34 equivalence claims.
- Acceptance: DRT, PR profile: 173 of 173 exported functions compared, 33,207 cases, 0 divergences; all ceilings are 0. The three new test files are green and could not run before the change (the codec was not there). 263 tests of the related files pass, `tests/drt-mutation-survivors.test.ts` 17. Steps 50, 74, 75, 77, 80 (both parts), 81, 86 and 90 exit 0. No `pnpm check`.
- Mutants of the report: 602: 561 killed (15 of them only by the nightly profile), 0 survived, 34 equivalent, 5 met only cases outside the model, 2 unreachable; 93.19 %.
- Cases outside the model, per function (63 of 173 have any; the others have none): json-keys auditEntry 98 of 200; json-keys labelledScores 94 of 200; predicate-agreement explainAll2 90 of 200; json-keys pointLineYFirst 89 of 200; schema-struct-widening describeSignature 88 of 200; json-keys amountField 88 of 200; predicate-agreement explainAny2 87 of 200; json-keys scoresLine 86 of 200; workflow-effect-rows syncRow 84 of 200; predicate-agreement explainCompare 83 of 200; payment-service makeReceipt 83 of 200; json-keys pointLine 83 of 200; predicate-agreement explainNegate 72 of 200; workflow-effect-rows optionRow 69 of 200; volume-quote quote 69 of 200; json-keys settingsLine 69 of 200; workflow-effect-rows flatMapRow 67 of 200; workflow-effect-rows genRow 64 of 200; workflow-effect-rows catchRow 64 of 200; workflow-effect-rows resultRow 63 of 200; workflow-effect-rows catchTagRow 62 of 200; volume-quote totalOrZero 62 of 200; volume-quote total 62 of 200; label-lattice meetLabel 62 of 200; volume-quote bulkTotal 60 of 200; label-lattice labelDominates 58 of 200; label-lattice compareLabels 57 of 200; json-keys countOrNull 57 of 200; workflow-effect-rows mapRow 56 of 200; predicate-agreement evalAll2 51 of 200; security-label join 50 of 200; label-lattice joinLabel 50 of 200; security-label meet 48 of 200; security-label compareLabels 47 of 200; number-guard-erasure isBoundedValue 46 of 200; predicate-agreement runAll2 45 of 200; json-depth-guard exceedsJsonDepth 45 of 200; security-label labelDominates 43 of 200; iterative-json-depth-guard exceedsJsonDepth 43 of 200; predicate-agreement evalAny2 40 of 200; predicate-agreement evalNegate 36 of 200; predicate-agreement runAny2 35 of 200; predicate-agreement evalMatcher 33 of 200; predicate-agreement runFilter 28 of 200; ledger-service transfer 28 of 200; json-predicates containsValue 28 of 200; ledger-service applyCredit 26 of 200; predicate-agreement runNegate 24 of 200; policy-trees evalChain 21 of 200; field-path-shape compareShapes 15 of 200; volume-quote basePrice 14 of 200; workflow-effect-rows lookup 13 of 200; json-parse tagCount 11 of 200; json-parse scoreOf 11 of 200; json-parse settingsRetries 10 of 200; predicate-tree evalTree 9 of 200; matcher-eval evaluateMExpr 8 of 200; json-parse settingsLabel 7 of 200; volume-quote handlingFee 6 of 200; decision-fold evalNode 6 of 200; predicate-tree evalTreeDirect 5 of 200; json-parse isObjectText 3 of 200; json-parse retryCount 2 of 200.
- Tree: 5583e3b9b0f04c8e63f646eccdc25ec4164aa5e6 (deaaed862); base eccb8f8a6 of T-P6-411.
- Baseline-only: no
- Probes: 44 mutants by hand before the first review: 2 could not be applied, 2 survived and were then killed by new rows. 15 of the generator repair: 14 killed; one was found by no test because the condition was tested twice, and that test was removed (b3e7395e6).
- Regenerated artifacts: changed: `pr.json`, `divergences.json`, `ceilings.json`, `mutation.json`, `report.json`, `corpus.report.digest.json`, and the oracles and modules of the corpus that hold an `unknown`.
- Flakes: none seen
- Evidence: 49f3873c4 to deaaed862; `.reports/tsl/drt/`
- Deviations: 1. The mutation report is merged from partial runs (above). 2. `nightly.json` is still in format 1 and was not made again.
- Open: `unknown-includes-nullish` survives the PR profile and is killed only by nightly case 1193; a small fixed case for it is being tried in T-P6-421. An object without a prototype is the matter of T-P6-423 and T-P6-421. The comparison covers what the corpus asks of an unknown value; 7 of the 28 defects that the reviewer put into `TsLean.Unknown` were not found by it. The module with one function per question, in T-P6-421, is for these.
- Next: merges after T-P6-411, whose branch has moved since eccb8f8a6: rebase, make the reports again where their inputs changed, and count again how many results are older.

### 2026-12-28T00:14Z · obj-O7-rev-421 · review → done, approved; one gate for T-P6-412, T-P6-421 and T-P6-432
- **Rebase**: on T-P6-411, T-P6-430 (`TslValue.dictV`, `holdsPlain`) and T-P6-442. By hand: a comment of `codec.ts`, the numbers of the revisions (EL-COMP-009 1.46, `spec/README.md`), and in EL-COMP-009 §7.3 the reason why a thrown value that holds an `unknown` is refused. Two oracles of the corpus were made again.
- **Mutation report**: the 156 results whose modules changed were measured again under the present generator: 561 killed (16 by the nightly profile only), 0 survived, 34 equivalent, 5 outside only, 2 unreachable; 93.19 %. **446 of the 602 are kept and older than an input that all share, the generator among them. One complete run is still owed before a phase exit.** T-P6-451 then changed `packages/tsir/src/flows.ts`, which all 602 share: no result is of the head that lands, and check-step 86 admits that (D-35).
- **What a kept result can hide**: `exceedsJsonDepth:const+1:3` stood as killed at case 26. The generator changed afterwards (the author's repair after the first review), and its first 200 cases have no case that kills it; the first is 556, in the nightly profile. The encoding reaches the depth: 99 of the 200 cases pass the limit. The input that killed it before is now a row of `packages/translate/test/unknown-holder-loop.test.ts`, green, and red with the mutant in the emitted Lean.
- **Tests**: 14 files, 335 tests, on the joint landing. `pnpm check` is deferred to the sentinel (PROTOCOL §9.2).

### 2026-12-28T02:09Z · obj-O7-rev-421 · done → done, what the gate found
- `packages/cli/test/drt-gate.test.ts`, "a passing run is held to the ceilings", took one name off the committed list of the functions that are not compared. All 173 are compared now, so the list is empty and nothing was taken off. The test takes a run in which one function was not compared, with the committed list (red) and with its name in it (green).
- `packages/translate/test/unknown-codec.test.ts` starts Lean and is in `SPAWNING_TESTS` now.
