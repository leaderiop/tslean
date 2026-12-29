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
  - "features/step-definitions/DrtSteps.ts"
  - "features/step-definitions/SharedWorld.ts"
  - "features/step-definitions/TransferSteps.ts"
  - "scripts/check-steps/67-mutation-policy.mjs"
  - "scripts/check-steps/68-test-time-budget.mjs"
  - "scripts/check-steps/71-census-freshness.mjs"
  - "scripts/check-steps/88-census-generality-fresh.mjs"
  - "scripts/check-steps/88-qadi-e2e-fresh.mjs"
  - "scripts/check-steps/89-generality-proofs.mjs"
  - "scripts/check-lost-lines.mjs"
  - "scripts/drt-mutation.d.mts"
  - "scripts/lib/census-generality.mjs"
  - "scripts/lib/drt-mutation-key.d.mts"
  - "scripts/lib/front-doors.mjs"
  - "scripts/lib/qadi-figure.mjs"
  - "scripts/lib/qadi-snapshot.mjs"
  - "scripts/lib/step-lanes.mjs"
  - "scripts/lib/temporary-room.mjs"
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/mutation-enumerate.mjs"
  - "scripts/mutation-equivalents.mjs"
  - "scripts/mutation-ledger.mjs"
  - "scripts/mutation-runner.mjs"
  - "scripts/plan-checks.mjs"
  - "stryker.config.gate.mjs"
  - "tests/census-generality.test.ts"
  - "tests/check-builtin-ids.test.ts"
  - "tests/check-step-10-adapter.test.ts"
  - "tests/check-test-types.test.ts"
  - "tests/contract-command.test.ts"
  - "tests/differential/evaluate-decision.differential.test.ts"
  - "tests/differential/for-of-head.differential.test.ts"
  - "tests/differential/label-lattice.differential.test.ts"
  - "tests/differential/policy-field-options.differential.test.ts"
  - "tests/differential/policy-history-options.differential.test.ts"
  - "tests/differential/policy-relationship-signature.differential.test.ts"
  - "tests/differential/policy-trees.differential.test.ts"
  - "tests/differential/predicate-agreement.differential.test.ts"
  - "tests/drt-mutation-survivors.test.ts"
  - "tests/mutation-enumerate.test.ts"
  - "tests/mutation-equivalents.test.ts"
  - "tests/mutation-gate.test.ts"
  - "tests/mutation-guard-census.test.ts"
  - "tests/mutation-incremental.test.ts"
  - "tests/mutation-ledger.test.ts"
  - "tests/mutation-runner-calibration.test.ts"
  - "tests/mutation-runner.test.ts"
  - "tests/mutation-timeouts.test.ts"
  - "tests/nightly-workflow.test.ts"
  - "tests/pipe-12-lean-scripts.test.ts"
  - "tests/qadi-snapshot.test.ts"
  - "tests/schema-alias-widening.test.ts"
  - "tests/schema-struct-widening.test.ts"
  - "tests/spec-gate.test.ts"
  - "tests/support/js-yaml.d.ts"
  - "tests/support/present.ts"
  - "tests/support/reuse-repository.ts"
  - "tests/tagged-data-union.test.ts"
  - "tests/test-time-budget.test.ts"
  - "tests/type-errors-open.json"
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

### 2026-12-29T13:52Z · obj-O7-rev-421 · first part ready for review, the task stays claimed
**Did.** The list went from 61 files with 719 errors to 12 files with 174. Each of the 12 is in the `touches` of another open task and follows when that has landed: compare-outputs, gate-readers, gate-table, heavy-guards, heavy-queue, memory-scope, spec-changes, step-record, test-record, test-reuse, test-reuse-modules, tsl-census-e2e.
**How.** The scripts changed in their JSDoc and `.d.mts` only; without comments and blank lines each `.mjs` is what it was. `tests/support/present.ts` ends a test that reads a part of what is missing. `tests/support/js-yaml.d.ts` types the one function of js-yaml that the tests call. New rows in `tests/check-test-types.test.ts` hold each `scripts/**/*.d.mts` to the names its script exports, red with a misspelt name.
**Tests that said another thing than the code.** None was found that tested nothing. Three had a wrong input or type: SharedWorld took `Accounts` from a module without it, so it was `any`; evaluate-decision ran qadi with our effect and not with qadi's own; schema-alias-widening used roles that its type forbids.
**Ran, green.** Every changed test file, but for what D-21 keeps from running. Of mutation-enumerate, -incremental and -gate the rows without Stryker ran.
**Gate, green on 824bc2c29.** source-readers, source-rows, static-steps, guards, test-lists, and `check-gate-readers.mjs --any`; also declared-inputs, test-reuse-during, test-reuse-changes, gates-on-the-repository, gate-table and vitest-projects.
**Not run (D-21).** mutation-ledger, mutation-runner and mutation-timeouts as they are: their `beforeAll` starts Stryker. In a trial copy without it, 16 rows of the ledger test and 43 of the runner test were green; nine were red, as they read what the `beforeAll` makes; 89 were left out. Of mutation-timeouts no row ran, only the compiler has read its changes. These three have to run when the runs of Stryker begin again.
**Not run.** drt-mutation-fresh, -key and -real-runs: only the types they read changed. The full `pnpm check` (PROTOCOL §9.2).
**Touches.** The branch stands on that of T-P6-606, so `--touches-diff` names the files of T-P6-606 until that has landed.

### 2026-12-29T14:03Z · obj-O7-rev-421 · first part, after the review of caf77c3d0
**Did.** `attestPackage` and `measureAdvisory` ask for every stage: a table with one stage had no type error and ended in a TypeError. `openQadi` asks for its argument. The report of Stryker has types in `buildReport` and is `unknown` in `fullDenominatorScore`, so no `any` is left among the new types. Comments only; the list stays at 12 files with 174 errors.
