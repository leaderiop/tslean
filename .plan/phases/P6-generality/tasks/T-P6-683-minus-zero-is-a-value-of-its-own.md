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
  - "packages/translate/src/print.ts"
  - "packages/translate/src/codec.ts"
  - "packages/smt/src/encode.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/handed.ts"
  - "spec/components/006-jsnum-semantics.md"
  - "spec/changes/CCR-EL-683.md"
  - "lean/TsLean/Array.lean"
  - "lean/TsLean/Examples/EmittedLoopProofs.lean"
  - "lean/TsLean/External.lean"
  - "lean/TsLean/Global.lean"
  - "lean/TsLean/Lib/Date.lean"
  - "lean/TsLean/Lib/DateOracle.lean"
  - "lean/TsLean/Lib/DateZone.lean"
  - "lean/TsLean/Lib/Json.lean"
  - "lean/TsLean/Map.lean"
  - "lean/TsLean/Num.lean"
  - "lean/TsLean/Oracle.lean"
  - "lean/TsLean/Spec.lean"
  - "lean/TsLean/String.lean"
  - "lean/TsLean/Value.lean"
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
  - "proof/TsLeanProofs/DecisionFold.lean"
  - "proof/TsLeanProofs/FieldPathShape.lean"
  - "proof/TsLeanProofs/Generality/A/SemverProofs.lean"
  - "proof/TsLeanProofs/Generality/B/TempoProofs.lean"
  - "proof/TsLeanProofs/JsonDepthGuard.lean"
  - "proof/TsLeanProofs/LabelLattice.lean"
  - "proof/TsLeanProofs/MatcherEval.lean"
  - "proof/TsLeanProofs/NumberGuardErasure.lean"
  - "proof/TsLeanProofs/PredicateAgreement.lean"
  - "proof/TsLeanProofs/PredicateTree.lean"
  - "proof/TsLeanProofs/SchemaStructWidening.lean"
  - "proof/TsLeanProofs/SecurityLabel.lean"
  - "proof/TsLeanProofs/LedgerAccounting.lean"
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
