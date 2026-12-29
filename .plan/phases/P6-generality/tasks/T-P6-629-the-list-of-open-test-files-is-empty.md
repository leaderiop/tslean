---
id: T-P6-629
title: "The list of test files with type errors is empty"
phase: P6
lane: process
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-29T13:31Z
size: M
priority: normal
depends_on: [T-P6-606]
human_gate: null
touches:
  - "tests/type-errors-open.json"
  - "features/step-definitions/DrtSteps.ts"
  - "features/step-definitions/SharedWorld.ts"
  - "features/step-definitions/TransferSteps.ts"
  - "tests/differential/evaluate-decision.differential.test.ts"
  - "tests/differential/for-of-head.differential.test.ts"
  - "tests/differential/label-lattice.differential.test.ts"
  - "tests/differential/policy-field-options.differential.test.ts"
  - "tests/differential/policy-history-options.differential.test.ts"
  - "tests/differential/policy-relationship-signature.differential.test.ts"
  - "tests/differential/policy-trees.differential.test.ts"
  - "tests/differential/predicate-agreement.differential.test.ts"
  - "tests/schema-alias-widening.test.ts"
  - "tests/schema-struct-widening.test.ts"
  - "tests/tagged-data-union.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-629 — The list of test files with type errors is empty

> **Filed 2026-12-29T13:31Z under PROTOCOL §16** (O3) by obj-O7-rev-421, on the coordinator's order. Reviewer: a16a6959638695214.

## Goal
`tests/type-errors-open.json` names no file, so every test in `tests/` and `features/` says of the code only what the compiler can confirm.

## Why
T-P6-606 holds the types of the tests against a list of 61 files with 719 errors. An error in a listed file can stand for a row that tests nothing, as the one of T-P6-608 did.

## Instructions
1. Small portions by folder. Files that no open task has in its `touches` come first; the others follow when those tasks have landed. T-P6-495 has the same owner, and T-P7-03 has not begun.
2. The type is repaired. No cast, no `any`, no comment and no `!` silences an error.
3. A wrong type of a script is repaired in the script, in its JSDoc or its `.d.mts`, and what the script does stays the same.
4. An error that shows a test which did not test what it says is told to the coordinator on its own, and repaired in a commit of its own.
5. The `touches` name the files of the portion that is under way.

## Acceptance criteria
- [ ] The list is empty, and the check needs it no longer or says why it stays
- [ ] Every changed test file was run
- [ ] The handoff names each test that did not test what it says, or that there was none
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
