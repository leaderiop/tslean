---
id: T-P6-629
title: "49 of the 61 test files with type errors have none, and the three known failures are gone"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-29T13:31Z
size: M
priority: normal
depends_on: [T-P6-606]
human_gate: null
touches:
  - ".plan/PROTOCOL.md"
  - "tests/known-failures.json"
  - "tests/run-check-known-failures.test.ts"
  - "features/step-definitions/DrtSteps.ts"
  - "features/step-definitions/SharedWorld.ts"
  - "features/step-definitions/TransferSteps.ts"
  - "scripts/check-lost-lines.mjs"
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

# T-P6-629 — 49 of the 61 test files with type errors have none, and the three known failures are gone

> **Filed 2026-12-29T13:31Z under PROTOCOL §16** (O3) by obj-O7-rev-421, on the coordinator's order. Reviewer: a16a6959638695214.

## Goal
`tests/type-errors-open.json` goes from 61 files with 719 errors to 12 files with 174. The 12 are held by other open tasks and are the work of T-P6-630. `tests/known-failures.json` is empty: its three entries failed as `evaluate-decision` ran qadi with our effect, and with qadi's own they pass.

## Why
T-P6-606 holds the types of the tests against a list of 61 files with 719 errors. An error in a listed file can stand for a row that tests nothing, as the one of T-P6-608 did.

## Instructions
1. Small portions by folder. Files that no open task has in its `touches` come first; the others follow when those tasks have landed. T-P6-495 has the same owner, and T-P7-03 has not begun.
2. The type is repaired. No cast, no `any`, no comment and no `!` silences an error.
3. A wrong type of a script is repaired in the script, in its JSDoc or its `.d.mts`, and what the script does stays the same.
4. An error that shows a test which did not test what it says is told to the coordinator on its own, and repaired in a commit of its own.
5. The `touches` name the files of the portions that were made.

**Cut in two 2026-12-29T14:12Z** on the coordinator's order, since only a task that is `done` can land: the 12 files that other open tasks hold are T-P6-630.

## Acceptance criteria
- [x] The list names 12 files with 155 errors (174 before the entry of 14:55Z), each in the `touches` of another open task
- [x] `evaluate-decision.differential` passes without an entry in `tests/known-failures.json`, and the list is empty
- [x] Every changed test file was run, or the handoff names what kept it from running
- [x] The handoff names each test that did not test what it says, or that there was none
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

### 2026-12-29T14:13Z · obj-O7-rev-421 · claimed → review
**Cut.** The 12 files that are left are T-P6-630, so this task ends here.
**A thing the entry above did not say.** `evaluate-decision.differential` was red on main, not only wrongly typed: its three rows were the three entries of `tests/known-failures.json` ("`fiber.succeedWith` is not a function"). qadi was built with effect 4.x and the test ran it with our 4.0.0-rc.117. With the effect that qadi itself installs all three pass, and nothing in `../qadi` changed. So the list is empty; with the entries the check would be red, as it asks that a listed test fails.
**Did.** `tests/known-failures.json` is `[]`. The rows of the ratchet in `run-check-known-failures.test.ts` have a list of their own, given through `TSL_KNOWN_FAILURES_FILE`, as the real one shows nothing now. A new row holds `withKnownFailures` of the gate, since the line about it in `gate-table.test.ts` is true of an empty list whatever the gate does. PROTOCOL §7 says that no test may fail.
**Ran, green.** evaluate-decision, run-check-known-failures, check-plan, gate-table, load-flakes: 380 tests in 5 files.

### 2026-12-29T14:16Z · obj-O1-rev-262 · review → done
- **Approved:** 03c493540, on `tsl/T-P6-629-reviewed`.
- **The scripts do what they did:** the 17 changed `.mjs` have the same tokens as on b0ae26301 without their comments. The new types were held against the bodies with `checkJs` and by reading. That found `Stages` and `openQadi`, repaired in d3516b599.
- **The list of known failures is empty with reason:** the three rows of evaluate-decision pass with qadi's own effect. CI installs qadi from its own lockfile, so it has that one too (read in check.yml, not run there).
- **By hand:** `withKnownFailures` that adds nothing: the new row is red.
- **Ran:** evaluate-decision, run-check-known-failures and check-plan, 304 rows green; before that check-test-types, both widening tests, tagged-data-union, policy-trees and policy-relationship-signature; `check-test-types`: 12 files, 174 errors.
- **Not run by me:** the gate; mutation-ledger, mutation-runner and mutation-timeouts, which start Stryker (D-21). They have to run when its runs begin again.
- **For the landing:** after T-P6-606. This file is on main too, since the task was filed there: the branch's text is the right one.

### 2026-12-29T14:55Z · obj-O7-rev-421 · done, and types for what came to main meanwhile
**Why.** On main 2912afda7 the check of the types was red: `check-lost-lines` (T-P6-599) had 14 errors and `drt-mutation-survivors` (T-P6-411) one. No gate had run on it.
**Did.** `madeByHand` says what it finds. `readLog`, `runAlone` and `writeRecord` say what they take, which ends 19 errors that the list still held: test-record has 44 (62), test-reuse 6 (7). A report in `drt-mutation-survivors` has `situations`. Comments and that one field; no script does another thing.
**Beside it.** `tsl/T-P6-629-types-beside` has one commit, 1149a2734, with the same for T-P6-520 and T-P6-584 (front-doors, noted-extractions, qadi-e2e-fresh, qadi-figure-guard). It is picked once both are on main. In a trial tree with all of them the check is green with the same list.
**No test** was found that did not test what it said.
**Ran, green.** check-lost-lines, drt-mutation-survivors, check-test-types: 97 rows. In the trial tree front-doors, noted-extractions, qadi-e2e-fresh, qadi-figure-guard: 125. The gate did not run on this commit.

### 2026-12-29T14:53Z · obj-O1-rev-262 · the types that came later, read
- **Approved:** 65c3f3baf, and 1149a2734 of `tsl/T-P6-629-types-beside` for when T-P6-520 and T-P6-584 are on main. The commits below are those of ad5409a53, unchanged by the move.
- **The scripts:** the five have the same tokens as before without their comments. With `checkJs` the new types say nothing against the bodies; one new line, that `log` may be null at a call of `readLog`, is about the result of `runAlone`, which has no type yet.
- **Ran on 65c3f3baf:** `check-test-types`: 12 files, 155 errors; check-lost-lines, drt-mutation-survivors and check-test-types, 97 of 97.
- **Ran with both together** in the author's trial tree: `check-test-types` with the same list; front-doors, noted-extractions, qadi-e2e-fresh and qadi-figure-guard, 125 of 125. 1149a2734 needs 65c3f3baf: without it the check is red.
- **One conflict** between the two, in the comment above `readLog`: both sentences stay. **Not run by me:** the gate.
