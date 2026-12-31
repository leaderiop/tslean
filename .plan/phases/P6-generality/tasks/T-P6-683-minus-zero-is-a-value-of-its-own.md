---
id: T-P6-683
title: "-0 is a value of its own in the model, so that 0 and -0 are never provably equal"
phase: P6
lane: lean
status: claimed
owner: obj-O1
claimed_at: 2026-12-30T19:10Z
size: L
priority: critical-path
depends_on: [T-P6-680]
human_gate: null
touches:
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
  - "packages/cli/test/assumption-texts.test.ts"
  - "packages/cli/test/claims.test.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - "packages/cli/test/fixtures/analyze-class-objects/src/input.ts"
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
  - "packages/translate/test/effect-oracle.test.ts"
  - "packages/translate/test/exponentiation.test.ts"
  - "packages/translate/test/external-lossy-arguments.test.ts"
  - "packages/translate/test/fixtures/date-local-time/zones.json"
  - "packages/translate/test/fixtures/mutation-model-run/harness.ts"
  - "packages/translate/test/mixed-logical-condition.test.ts"
  - "packages/translate/test/model-run.test.ts"
  - "packages/translate/test/mutation-emit-print.test.ts"
  - "packages/translate/test/mutation-expr-s04.test.ts"
  - "packages/translate/test/mutation-model-run-library.test.ts"
  - "packages/translate/test/mutation-model-run-numbers.test.ts"
  - "packages/translate/test/mutation-model-run-stmts.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/support/runs-as-node.ts"
  - "packages/translate/test/support/throw-free.ts"
  - "packages/translate/test/support/value-printer.ts"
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
  - ".reports/tsl/census/generality/against-node.md"
  - ".reports/tsl/census/generality/census.json"
  - "packages/cli/test/analyze-declared-values.test.ts"
  - "packages/cli/test/fixtures/analyze-declared-values/src/contracts.ts"
  - "packages/cli/test/report-size.test.ts"
  - "packages/front/test/function-parameter-determinism.test.ts"
  - "packages/translate/test/constant-initialiser-17.test.ts"
  - "packages/translate/test/expression-chain-depth.test.ts"
  - "packages/translate/test/fixtures/constant-initialiser-17/forms/input.ts"
  - "packages/translate/test/fixtures/constant-initialiser-17/headline/input.ts"
  - "packages/translate/test/fixtures/typeof-value-in-constants/input.ts"
  - "packages/translate/test/minus-zero-census.test.ts"
  - "packages/translate/test/mutation-expr-s03.test.ts"
  - "packages/translate/test/mutation-expr-s06.test.ts"
  - "packages/translate/test/mutation-expr-s07.test.ts"
  - "packages/translate/test/option-truthiness-if.test.ts"
  - "packages/translate/test/typeof-value-in-constants.test.ts"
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

## Acceptance criteria
- [ ] The list of the catch-all rows stands here
- [ ] The programs of T-P6-680 with 0 and -0 are not PROVEN; red before the change
- [ ] Every operation equals Node on the grid with -0 (compared by `Object.is`)
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
Arithmetic on fractions (T-P11-02 to T-P11-05).

## Handoff log
