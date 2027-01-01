---
id: T-P6-814
title: "A Set or a Map of more than about 120 texts in a constant is refused, because Lean compares each text with all before it"
phase: P6
lane: translate
status: done
owner: obj-O7
claimed_at: 2027-01-01T11:30Z
size: M
priority: normal
depends_on: [T-P6-236]
human_gate: null
touches:
  - "scripts/lib/tslean-imports.mjs"
  - "lean/TsLean.lean"
  - "lean/TsLean/DistinctTexts.lean"
  - "lean/TsLean/Map.lean"
  - "lean/TsLean/Set.lean"
  - "lean/TsLeanCorpus/Apps/**"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/expr/lib-call.ts"
  - "packages/translate/src/model-run/expr/lib-call.ts"
  - "packages/translate/src/model-run/library/call.ts"
  - "packages/translate/test/fixtures/constant-kernel-budget/**"
  - "packages/translate/test/fixtures/constant-from-plain-object/**"
  - "packages/translate/test/recorded/**"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/model-run/costs.ts"
  - "packages/translate/src/model-run/counters.ts"
  - "packages/translate/src/model-run/values.ts"
  - "packages/translate/src/model-run/library/keyed.ts"
  - "packages/translate/test/constant-kernel-budget.test.ts"
  - "packages/translate/test/constant-long-text.test.ts"
  - "packages/translate/test/facade.test.ts"
  - "packages/translate/test/mutation-emit-facade.test.ts"
  - "packages/translate/test/table-of-texts.test.ts"
  - "vitest.config.ts"
  - "spec/components/015-jscollections-semantics.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-817.md"
  - "spec/changes/CCR-EL-830.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-830
---

# T-P6-814 — Tables of texts without a comparison of every pair

> **Filed 2027-01-01 under PROTOCOL §16** (O7) by obj-O7, on the order of the coordinator. A table of 150 words is ordinary in real programs, and the budget of T-P6-236 refuses it.

## Goal
A module constant that reads a `Set`, a `Map` or an `Object.fromEntries` of 300 different texts is accepted, and Lean takes seconds for it at most.

## Measured first
Thousand million user instructions above an empty file, words of 6 letters, Lean 4.34.0:

| words | 50 | 100 | 150 | 200 | 300 |
|---|---|---|---|---|---|
| `Set`, today | 2.0 | 6.7 | 13.9 | 23.8 | 51.7 |
| `Set`, sorted once | 0.9 | 1.9 | 2.9 | 3.8 | 5.9 |
| the same with one text twice | 2.1 | 6.9 | 14.5 | 24.7 | 52.4 |
| `Map` with values, today | 2.1 | 6.9 | 14.3 | 24.3 | 52.3 |
| `Map` with values, sorted once | 1.0 | 2.0 | 3.1 | 4.2 | 6.4 |

A search tree is as good on mixed words, but takes five times as long as on mixed ones where 200 words are in order already, as tables often are.

## Instructions
1. `JsSet.ofTexts` and `JsMap.ofTexts`: a merge sort, a look at neighbours, and the list itself where all texts differ; otherwise the old form. A theorem for every list says that each is the old form, without a new axiom and without `native_decide`.
2. The order of insertion stays what Node shows.
3. The budget counts both cases at their measured price: a list with a text twice costs the sort and the old form.
4. One row at 300 words, and the sizes 124 to 296 leave the list of refused tables in CCR-EL-817.

## Not meant
Number keys: a step of its own afterwards (NaN, -0 and fractions have to behave as today, with rows against Node). A sort by a function stays as it is.
It changes `lean/`, so it lands in one round with other work on `lean/`.

## Handoff

### 2027-01-01T13:30Z · obj-O7 · claimed → review
- **Library.** `lean/TsLean/DistinctTexts.lean` sorts the keys by merging and looks at neighbours. `JsSet.ofTexts`, `JsMap.ofTexts` and `JsMap.fromTexts` take the list as it is where all keys differ, and the plain form otherwise. `JsSet.ofTexts_eq`, `JsMap.ofTexts_eq` and `JsMap.fromTexts_eq` say for every list that they are the plain forms. Axioms: `propext`, `Quot.sound`; no `native_decide`. A row prints them.
- **Only in the text of a constant.** A function keeps `ofValues`, `ofEntries` and `fromEntries`: with the new forms there, two proofs of the corpus (`VisibleFields`, `SecurityLabel`) broke, since they unfold the plain ones. So a constant that calls a function which builds the table is counted, and refused, as before.
- **Budget.** The reference run counts the comparisons of the same merge, and stops where the first two equal keys stand side by side, as Lean does. Then it adds the plain form if a key came twice. At most 0.185 thousand million instructions per thousand steps were measured; the budget assumes 0.21.
- **Price of a whole constant** (thousand million instructions): `Set` of 300 words 7.8, 470 words 11.6; `Map` with values, 300 words 9.0; 150 words with one twice 15.9, which the budget refuses, as before. Above an empty file, 300 words: `Set` 51.7 before and 5.9 now, `Map` 52.3 and 6.4, a `Set` with a word twice 52.4 now: the plain form, and the sort up to that word.
- **New limit:** about 466 words, by depth. Words with a long common beginning reach it earlier: 300 with 40 letters in common are refused.
- **A little less than before** in two shapes, measured by the reviewer (a7fb9eca0ca867727): two to five keys with a very long common beginning (2 keys at 2,812 letters, 3,000 before; 5 at 913, 984 before), and a table whose greatest word comes twice (128 words, 136 before). The sort is paid on top of the plain form there.
- **Order of insertion, first place and last value of a key that comes twice:** 164 generated tables against Node, with lone surrogates, the empty text and index-like keys.
- **Mutants by hand:** 16 of 17 killed, with a control run. The survivor changes the price of one comparison: like all prices it is a measured number, and the rows name it.
- **Not run:** the whole suites of the translator and the cli, and the corpus of programs.
- **Left for a step of its own:** keys that are numbers.

### 2027-01-01T12:20Z · obj-O6 · review → done (code head dec916c96)
- **Read:** the change, the Lean file and its theorems, and the repair 8d5247eff (`TsLean.DistinctKeys` is the 1,335th module that `import TsLean` loads). `lean/` and the source of the translator are the same at 11c08ca94 as at the head that I measured, c49487435.
- **Own measurement:** 23 shapes of tables of texts, each at its largest admitted size, in Lean alone. The dearest took 14.9 thousand million user instructions (32 words of 200 letters), and the budget promises 18. Words: 459 where 136 were admitted before.
- **No finding that blocks.** Two shapes have a little less room than before: 2 to 5 keys with a very long common beginning, and the greatest word twice (128, before 136). The handoff names both.
- **Gate of landing place 2 on 11c08ca94 (main f2cd8b3ae with T-P6-813, 814 and 818), as the place reported it:** 26 checks green. Translate, 467 files (448 run, 18 reused), had one red, `minus-zero-census.test.ts`; front 407 files and 23,795 tests, cli 128 and 3,126, drt 51 and 1,114 with one skipped: green, `cli/test/drt.test.ts` only in the repeat. Lean build, corpus, proofs, `recorded-tsir`, `outcomes` and `generality-proofs` green. The red is repaired in dec916c96, which changes one test file of Lean. The place holds the repaired head once more before it merges; this entry was written before that.
- **Not run by me:** the test files, the mutants, the corpus, the goldens and the whole suites. Nobody ran `pnpm check` or mutation tests by Stryker.
- **Open:** several long texts in one definition (T-P6-820).
