---
id: T-P6-820
title: "A text of more than 7046 units with a lone surrogate, and a very long plain text, are accepted and Lean rejects them; one number 2000 times in a Set takes longer than the budget promises"
phase: P6
lane: translate
status: done
owner: obj-O7
claimed_at: 2027-01-01T10:58Z
size: M
priority: normal
depends_on: [T-P6-818]
human_gate: null
touches:
  - "lean/TsLean/Set.lean"
  - "packages/translate/src/print.ts"
  - "packages/translate/src/literal-size.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/scope.ts"
  - "packages/translate/src/emitters.ts"
  - "packages/translate/src/model-run/questions.ts"
  - "packages/translate/src/expr/emit.ts"
  - "packages/translate/src/expr/str-concat.ts"
  - "packages/translate/src/expr/flat-chains.ts"
  - "packages/translate/test/literal-in-pieces.test.ts"
  - "packages/translate/src/model-run/costs.ts"
  - "packages/translate/src/model-run/counters.ts"
  - "packages/translate/test/long-text-that-no-run-reads.test.ts"
  - "packages/translate/test/lone-surrogate-literals.test.ts"
  - "packages/translate/test/constant-kernel-budget.test.ts"
  - "packages/translate/test/constant-long-text.test.ts"
  - "packages/translate/test/table-of-numbers.test.ts"
  - "packages/translate/test/literal-of-many-elements.test.ts"
  - "packages/translate/test/mutation-emit-print.test.ts"
  - "vitest.config.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-835.md"
  - "packages/translate/src/unions.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/expr/spread-merge.ts"
  - "packages/translate/src/model-run/expr/str-concat.ts"
  - "packages/translate/test/fixtures/long-tags/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-835
---

# T-P6-820 — Long texts in pieces, and a Set that decides before it goes on

> **Filed 2027-01-01 under PROTOCOL §16** (O7) by obj-O7, on the order of the coordinator.

## Goal
No text that the translator accepts is rejected by Lean for its length, and a `Set` of one repeated number stays within the budget.

## Measured first (Lean 4.34.0, thousand million user instructions of a file)
- One list of Lean has at most about 7050 elements. Units of a text with a lone surrogate: 7046 pass, 7125 fail. Plain text: 260000 bytes pass, 520000 fail.
- In pieces (`TsLean.List.ofPieces`): 9000 units 20.4, 20000 pass, 40000 fail on Lean's time; plain text of 2400000 bytes passes.
- One number 2000 times by `ofValuesM`: 14.3; with an `addM` that decides first 2.8 (4000 times: 4.4).

## Instructions
1. Long texts are written in pieces as long lists are. Short texts keep their form byte for byte.
2. Units have their measured price or a limit within the promise of the budget: one number, with a row just below and just above it in Lean.
3. Find where a plain text starts to fail, with a row above that size; a dear run goes to the daily checks.
4. One row for a text inside a list, a record or a table.
5. `JsSet.addM` decides before it goes on, with the theorem. Name the same undecided `if` in the other monadic steps of the library; repair only what is as small.
6. `lake build TsLean TsLeanCorpus TsLeanProofs` before the review.

It changes `lean/`, so it lands with other work on `lean/`. The round of T-P6-814 and T-P6-818 does not wait for it.

## Handoff

### 2027-01-01T13:16Z · obj-O7 · claimed → review (head 5eebc6cb4, five commits on 11c08ca94)
- **Did.** A text of more than 1000 list elements is written in lists that are functions of their own (`TsLean.List.ofPieces`). `JsSet.addM` decides before it goes on, with `addM_eq`. CCR-EL-835.
- **One count for all that a definition builds.** Lean's code generator ends at some 3700 elements that ONE definition builds, whatever they belong to: measured in a call, a record, a list, a comparison and a joined text. `literal-size.ts#BUILT_WHOLE` is 1800, and the threshold of T-P6-741 (a weight of 600, three elements each) is derived from it. In a definition that builds more, each long text is a `TsLean.piece`, and a concatenation is in pieces of at most 256 parts. No new name in Lean.
- **Tags.** A tag or another constant of a type of more than 64 bytes is a piece wherever it is written (`unions.ts#tagTerm`): a codec has every tag of a type in one definition, and ten of 4000 bytes ended Lean there.
- **Lost, and accepted by the coordinator and the reviewer:** a text with a lone surrogate of 6001 to 7046 units is refused, though Lean took it; so is a list past the new weight whose texts are mostly the same.
- **Limits that stay:** a union with 40 tags of 7990 bytes runs out of heartbeats in `tsTag`, on main too. The price of a fraction, 3 elements, is an estimate: 590 in a constant beside each other pass.
- **Mutants by hand:** 11 of the count, all killed after one new row, with a control that passes. The codec row fails with the old tag term. None of the edits in `emit.ts`, `str-concat.ts` and `flat-chains.ts`.
- **Run:** `long-text-that-no-run-reads` (8), static-steps and source-readers at 5eebc6cb4. Corpus (161), goldens (54) and six files of codecs and shared types (126 tests) on the code of 499bb4ed6. The seven older files of texts and literals at 165db3ea8 or just before its commit, so before the tags were changed.
- **Not run by me:** the whole suites, and no Lean on a head joined with T-P6-450. Landing place 2 runs the Lean build and the censuses on that join.
- **Places that write a tag without a row for a long one:** `narrowedRecord`, `element-narrowing.ts`, `expr/tags.ts`, `chosenVariant`, `external-operands.ts`. Nobody has tried the last one with a long tag.
- **Review** (a7fb9eca0ca867727): three rounds, each with a program that Lean refused: several long texts in one definition, texts that other constants read, the codec of an `as const` record. Yes to 5eebc6cb4 with no open finding.

### 2027-01-01T14:22Z · obj-O6 · review → done (code head 69b582452)
- **Read:** the whole change, in three rounds. Its five commits here are the same as those I accepted (range-diff against 5eebc6cb4).
- **Programs of my own, in Lean:** tags of an `as const` record pass at 10 of 4,000 bytes, 9 of 20,000, 9 of 60,000, 40 of 7,990 and 300 of 500; the dearest takes 5.4 s. Unions with long tags pass up to 9 of 60,000 bytes, 40 of 2,000 and 100 of 70. Before the last commit also: 9,900 operands, fractions, bigints, booleans and optionals, 1,600 pairs, 1,400 records and thirty texts of 5,000 bytes in one definition.
- **Against Node:** of 16 functions with tags of 70 to 8,100 bytes, 13 agree. One calls an external. The other two read a cast and agree where the cast is true, as on main.
- **Findings, all repaired:** several long texts in one definition, texts that other constants read, and the codec of an `as const` record.
- **Gate of landing place 2 on 69b582452, as the place reported it:** green, 27 checks. Front 408 files with 23,883 tests (392 files from green records), translate 467 with 5,904, cli 129 with 3,147, drt 51 with 1,114 and 1 skipped.
- **Not run by me:** the test files and the whole suites. Nobody ran `pnpm check` or the mutation tests.
- **Open:** a union with 40 tags of 7,990 bytes runs out of heartbeats in `tsTag`, on main too. Nobody has tried `external-operands.ts` with a long tag. The losses that CCR-EL-835 names are accepted.
