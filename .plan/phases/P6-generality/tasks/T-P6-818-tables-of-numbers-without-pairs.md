---
id: T-P6-818
title: "A Set or a Map of more than 129 numbers in a constant is refused, because Lean compares each number with all before it"
phase: P6
lane: translate
status: claimed
owner: obj-O7
claimed_at: 2027-01-01T14:30Z
size: M
priority: normal
depends_on: [T-P6-814]
human_gate: null
touches:
  - "lean/TsLean.lean"
  - "lean/TsLean/DistinctTexts.lean"
  - "lean/TsLean/DistinctKeys.lean"
  - "lean/TsLean/Map.lean"
  - "lean/TsLean/Set.lean"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/model-run/costs.ts"
  - "packages/translate/src/model-run/counters.ts"
  - "packages/translate/src/model-run/library/keyed.ts"
  - "packages/translate/test/constant-kernel-budget.test.ts"
  - "packages/translate/test/fixtures/constant-kernel-budget/**"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/facade.test.ts"
  - "packages/translate/test/mutation-emit-facade.test.ts"
  - "packages/translate/test/table-of-numbers.test.ts"
  - "packages/translate/test/table-of-texts.test.ts"
  - "vitest.config.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/015-jscollections-semantics.md"
  - "spec/changes/CCR-EL-817.md"
  - "spec/changes/CCR-EL-830.md"
  - "spec/changes/CCR-EL-831.md"
  - "lean/TsLean/Tests/MinusZero.lean"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-831
---

# T-P6-818 — Tables of numbers without a comparison of every pair

> **Filed 2027-01-01 under PROTOCOL §16** (O7) by obj-O7, on the order of the coordinator: the second step of T-P6-814.

## Goal
A module constant that reads a `Set` or a `Map` of 300 different whole numbers is accepted.

## Measured first
Thousand million user instructions above a table of two numbers, in a prototype, Lean 4.34.0:

| numbers | 100 | 300 | 1000 |
|---|---|---|---|
| `Set`, today | 17 | 157 | |
| `Set`, sorted once | 1.2 | 4.1 | 15.0 |
| with one number twice | 17.7 | | |

## Instructions
1. `JsSet.ofNumbersM` and `JsMap.ofNumbersM`: where every key is a whole number and all are different, the list itself; otherwise `ofValuesM` and `ofEntriesM`. A theorem for every list says that each is the old form, failures too, without a new axiom and without `native_decide`.
2. NaN, -0, the infinities and fractions behave as today: one such key takes the old form. Rows against Node.
3. The sort of `DistinctTexts` serves both kinds of key.
4. Only in the text of a constant, as in T-P6-814. The budget counts both cases at their measured price.
5. CCR-EL-817 and CCR-EL-830 say what is refused now.

It changes `lean/`, so it lands in one round with other work on `lean/`.

## Handoff
