---
id: T-P6-818
title: "A Set or a Map of more than 129 numbers in a constant is refused, because Lean compares each number with all before it"
phase: P6
lane: translate
status: review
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

### 2027-01-01T10:34Z · obj-O7 · claimed → review
- **Library.** `DistinctTexts.lean` is `DistinctKeys.lean` now: one merge sort for both kinds of key, with the order as an argument. `JsSet.ofNumbersM` and `JsMap.ofNumbersM` take the list as it is where all keys are different whole numbers, and `ofValuesM` and `ofEntriesM` otherwise. `ofNumbersM_eq` says for every list, failures included, that they are these plain forms. Axioms: `propext`, `Quot.sound`; no `native_decide`.
- **Only in the text of a constant**, as in T-P6-814.
- **Price of a whole constant** (thousand million user instructions, an empty one takes about 1.2): `Set` of 100 numbers 2.1, 300: 4.5, 1000: 13.1; `Map` of 300: 5.8. With the plain form, 100 numbers with one twice or with a fraction 10.0, as before. Before, 300 numbers took about 157 above a table of two. At most 0.18 per thousand steps were measured; the budget assumes 0.21.
- **Limits**, by search with keys of up to six digits: `Set` 1146 in no order and 1471 sorted, `Map` 679; with a number twice `Set` 129 and `Map` 123. For texts of six letters: `Set` 465, `Map` 373; with one twice `Set` 137. CCR-EL-817 and the row of `TSL-E502` name them.
- **NaN, -0, the infinities, fractions and a number twice** take the plain form and its price. 178 tables agree with Node; two fractions in one table fail in the model as before.
- **Mutants by hand:** 12 of 12 killed on the head joined with 039dde16b, with a control run that passes, on the rows that the change touches.
- **Run on that head:** `lake build` with the proofs, the corpus (161) and the goldens (54) byte-identical, six test files (396 tests). After it only the spec row, CCR-EL-831 and plan files changed.
- **Not run:** the whole suites of the translator and the cli. `record-tsir` neither: the task changes nothing in the front end.
- **Found in the review** (a7fb9eca0ca867727, yes at c49487435; 24 shapes at their largest admitted size in Lean, the budget promises at most 18):
  - The smallest limit of a `Set` of different numbers is 1115, in the worst order for a merge. All tables of different numbers stay within the promise, the dearest at 16.2 (1501 falling numbers).
  - Negative literals in the source stop at 196, by the 400 steps of a `do` block; before, the budget stopped them at 112.
  - **Open, older than this task:** one and the same number 2030 times takes 19.9, above the promise (21.4 for 2274 before). `NUMBER_KEY_COST` is too small for a long list with few different keys.
