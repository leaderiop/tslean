---
id: T-P6-820
title: "A text of more than 7046 units with a lone surrogate, and a very long plain text, are accepted and Lean rejects them; one number 2000 times in a Set takes longer than the budget promises"
phase: P6
lane: translate
status: claimed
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
