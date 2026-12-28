---
id: T-P6-483
title: "A command that hangs in a test holds the run for good: the blocking call has no limit, and the row's own limit cannot speak"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-28T08:06Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "features/step-definitions/AuthorizationSteps.ts"
  - "features/step-definitions/PaymentSteps.ts"
  - "features/step-definitions/TransferSteps.ts"
  - "features/step-definitions/VerifySteps.ts"
  - "packages/cli/test/analyze-bigint.test.ts"
  - "packages/cli/test/analyze-type-valid.test.ts"
  - "packages/cli/test/extract-crash-freedom.test.ts"
  - "packages/cli/test/extract.test.ts"
  - "packages/cli/test/helper-ends.test.ts"
  - "packages/cli/test/main.test.ts"
  - "packages/drt/test/date-zones.test.ts"
  - "scripts/lib/gate-rules.mjs"
  - "tests/blocking-calls-guard.test.ts"
  - "tests/check-step-10-adapter.test.ts"
  - "tests/contract-command.test.ts"
  - "tests/gate-readers.test.ts"
  - "tests/gates-on-the-repository.test.ts"
  - "tests/hand-mutants-answers.test.ts"
  - "tests/long-run-options.test.ts"
  - "tests/memory-scope.test.ts"
  - "tests/mutation-guard-census.test.ts"
  - "tests/run-command.test.ts"
  - "tests/spec-gate.test.ts"
  - "tests/support/drt-mutation-roots.ts"
  - "tests/support/hand-mutants-repository.ts"
  - "tests/support/run-command.d.mts"
  - "tests/support/run-command.mjs"
  - "tests/temporary-room.test.ts"
  - "tests/test-reuse.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-483 — A command that a test starts always has a limit

> **Filed 2026-12-28T08:03Z under PROTOCOL §16** by obj-O7-rev-421, on the coordinator's order, a slice of O3.

> **Claimed by obj-O7-rev-421; first slice, on the coordinator's order:** the helper (a kill limit always, the whole process tree ends, a killed command never looks like an exit code), the guard with its shrinking list, and the calls that start Node or the CLI in files that no open branch touches. The git calls and the small system programs follow; files that are held stay on the list. T-P6-464 is no dependency any more: `analyze.test.ts` is on the list until it lands. Reviewer: a1633c41cdf09db76.

## Goal
A command that hangs in a test ends red, in each test file, and no new blocking call without a limit gets in.

## Why
`spawnSync`, `execFileSync` and `execSync` block the process of the test. The limit of the row is a timer of the same process, so it is looked at only after the command has returned. A command that never returns holds the run until something outside stops it, and then no row has a name.
Found in `packages/cli/test/analyze.test.ts` when its limits were made longer, and repaired there (it lands with T-P6-464): `runCli` kills the command after 100 s. A program that never ends, with a limit of 3 s, made each of the three rows tried red with ETIMEDOUT.
The other test files have 200 calls without a limit in 82 files (list below): about 100 start Node or the CLI, 49 git, the rest are small system programs (`chmod`, `cp`, `mkdir`, `ps`, `cc`).

## Instructions
1. One shared helper for tests that starts a command and always has a kill limit (SIGKILL). A command that passes it throws, with the command and the limit in the message, and never looks like an exit code: a row that expects exit code 1 must not go green for a kill.
2. The limit of the call is shorter than that of its row, or the row goes red without the name of the command. Look at the rows with a limit below the default of the helper.
3. Look whether the kill reaches what the command started itself (`lake`, the oracle, workers); T-P6-391 is about helpers that end with their parent.
4. The calls of the list use the helper. Those that start Node, the CLI, Lean or git first. `chmod` and `mkdir` can be the functions of `node:fs`.
5. A guard refuses the bare call in tests and their helpers. Calls inside the text of a program that a test writes to a file are not meant. If open branches would conflict too much, the guard may begin with a list of the files that are left, which may only get shorter.
6. The packages are checked against small declarations of Node (`packages/cli/src/node-cli.d.ts`): there `spawnSync` has `timeout` and `killSignal`, and `execFileSync` has not.

## Acceptance criteria
- [x] A program that never ends makes a row red within the limit of the helper, with the name of the command
- [x] A killed command is not taken for an exit code
- [x] The guard refuses a new bare call, and has a row for each of the three functions
- [x] No bare call is left in the list, or the list of the guard names what is left
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## The calls without a limit
Lines at d4be1de2d (2026-12-28), found by matching brackets in the text, not by a parser: read each before you change it.

- `features/step-definitions/AnalyzeSteps.ts`: 84
- `features/step-definitions/AuthorizationSteps.ts`: 76
- `features/step-definitions/DrtSteps.ts`: 141, 175
- `features/step-definitions/ExtractSteps.ts`: 62
- `features/step-definitions/PaymentSteps.ts`: 21, 188
- `features/step-definitions/TransferSteps.ts`: 18
- `features/step-definitions/VerifySteps.ts`: 163
- `packages/cli/test/analyze-bigint.test.ts`: 22
- `packages/cli/test/analyze-lean-replay.test.ts`: 74, 327, 728, 755
- `packages/cli/test/analyze-type-valid.test.ts`: 27
- `packages/cli/test/cross-module-ref.test.ts`: 30
- `packages/cli/test/drt-gate.test.ts`: 606, 806
- `packages/cli/test/drt.test.ts`: 167, 447, 562, 588, 622, 667
- `packages/cli/test/drt-zones.test.ts`: 51, 108
- `packages/cli/test/extract-crash-freedom.test.ts`: 35
- `packages/cli/test/extract.test.ts`: 22
- `packages/cli/test/helper-ends.test.ts`: 45, 161
- `packages/cli/test/lean-toolchain.test.ts`: 40, 274, 302, 327
- `packages/cli/test/main.test.ts`: 22
- `packages/cli/test/oracle-build.test.ts`: 193, 220, 332, 359, 414, 434, 448, 494
- `packages/cli/test/pipeline.test.ts`: 970
- `packages/cli/test/report.test.ts`: 567
- `packages/cli/test/schema-domain-report.test.ts`: 261
- `packages/cli/test/support/verify-run.ts`: 29
- `packages/cli/test/verify-interrupt.test.ts`: 37, 49, 60
- `packages/drt/test/compile-cache.test.ts`: 20, 96, 163
- `packages/drt/test/date-zones.test.ts`: 92, 214, 224
- `packages/drt/test/worker-isolation.test.ts`: 135
- `packages/drt/test/zone-window.test.ts`: 74, 140
- `packages/front/test/computed-key-of-a-class.test.ts`: 35
- `packages/front/test/overloaded-declaration.test.ts`: 44
- `packages/smt/test/solver-memory.test.ts`: 11
- `packages/translate/test/clock-reads.test.ts`: 76
- `packages/translate/test/constant-calls-function.test.ts`: 91
- `packages/translate/test/constant-initialiser-16.test.ts`: 50
- `packages/translate/test/container-reads.test.ts`: 78
- `packages/translate/test/date-local-time.test.ts`: 104
- `packages/translate/test/date-string-parse.test.ts`: 105
- `packages/translate/test/lean-reserved-names.test.ts`: 82, 105
- `packages/translate/test/unsound-programs.test.ts`: 130
- `tests/census-generality.test.ts`: 758
- `tests/check-extract-callers.test.ts`: 157, 162
- `tests/check-step-10-adapter.test.ts`: 54, 96, 129
- `tests/check-translate-imports.test.ts`: 76
- `tests/compare-outputs.test.ts`: 83, 117, 239, 614
- `tests/contract-command.test.ts`: 37, 113, 128
- `tests/drt-mutation-post-state.test.ts`: 493
- `tests/gates-on-the-repository.test.ts`: 11
- `tests/gate.test.ts`: 54, 63, 334, 523, 838, 957
- `tests/hand-mutants.test.ts`: 96, 146, 186, 362
- `tests/heavy-queue.test.ts`: 258, 275, 365, 372, 552, 632, 640
- `tests/load-flakes.test.ts`: 258, 429
- `tests/mutation-equivalents.test.ts`: 40
- `tests/mutation-gate.test.ts`: 959, 1042
- `tests/mutation-guard-census.test.ts`: 960, 1000, 1003
- `tests/mutation-incremental.test.ts`: 44, 75, 94, 451
- `tests/mutation-ledger.test.ts`: 81, 110, 175, 551, 644, 646, 647, 649, 650, 1035, 1148, 1149, 1150, 1151, 1152
- `tests/mutation-runner-calibration.test.ts`: 46
- `tests/mutation-runner.test.ts`: 97, 463, 673, 1287, 1517, 1990, 2152
- `tests/mutation-scope.test.ts`: 145
- `tests/mutation-timeouts.test.ts`: 59, 340
- `tests/nightly-workflow.test.ts`: 84, 120, 174, 330
- `tests/pipe-11-lean-run.test.ts`: 133
- `tests/pipe-12-lean-scripts.test.ts`: 71, 180
- `tests/qadi-snapshot.test.ts`: 46, 187, 456
- `tests/recorded-tsir-faults.test.ts`: 88, 95, 118, 135, 163
- `tests/record-tsir.test.ts`: 112
- `tests/run-check-known-failures.test.ts`: 50, 217, 225
- `tests/spec-changes.test.ts`: 32, 54
- `tests/spec-gate.test.ts`: 36
- `tests/step-record.test.ts`: 301, 444, 529
- `tests/suite-record.test.ts`: 34, 584
- `tests/support/gate-world.ts`: 18, 169, 247
- `tests/support/reuse-repository.ts`: 17, 34
- `tests/support/start-times.ts`: 12
- `tests/test-record.test.ts`: 19, 22, 36, 59, 141, 168, 177, 311, 317, 687, 822
- `tests/test-reuse-commands.test.ts`: 22, 36
- `tests/test-reuse-during.test.ts`: 62
- `tests/test-reuse.test.ts`: 72, 189
- `tests/tsl-census-readonly.test.ts`: 139
- `tests/with-main-lock.test.ts`: 32, 65, 134, 223, 251
- `tests/worker-result.test.ts`: 20, 48, 108

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T08:20Z · obj-O7-rev-421 · claimed → claimed (first slice, for review)
- Did: `tests/support/run-command.mjs` (with `.d.mts`): `runCommand` always has a kill limit (100 s when none is given) and answers `{ code, stdout, stderr }`; a command that did not end by itself throws a `CommandFailure` without `status` or `code`. All that the command had started is ended: it is found by a variable that children inherit (`TSL_TEST_COMMAND`, read in `/proc/<pid>/environ`) and by descent, stopped, then killed. `tests/blocking-calls-guard.test.ts` parses the tests of the root and of the packages, their helpers and the step definitions, and refuses a call of `spawnSync`, `execFileSync` or `execSync` without `timeout`, also under another name or handed on. Its list `LEFT` has 180 calls in 73 files and may only get shorter. The calls that start Node or the CLI use the helper in 14 files that no open branch holds.
- Acceptance: 18 test files green (the two new ones, `vitest-projects`, `test-tree-purity`, the 10 converted test files, 4 features of 44 rows, `tsc -p packages`). A row that does not end: red after the limit, with the name of the command.
- Tree: 28b20e48e; base a9ec5f59f
- Baseline-only: no
- Probes: 15 hand mutants; 12 killed (one of them, no limit at all, held the test run until my own limit ended it: the fault this task is about). Three survived: a check that did nothing is gone, and two rows are stricter and see theirs now. A planted bare call, and a list that is too long, are refused.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: none
- Deviations: `depends_on` T-P6-464 is dropped; `packages/cli/test/analyze.test.ts` is on the list. Once its own repair has landed, the guard asks to take that file out.
- Open: the git calls, the small system programs, and the files that open branches hold (all in `LEFT`). What ends the tree works on Linux only (`/proc`); elsewhere the first process alone is killed. A program that emptied its environment is found by its parent only, so one whose parent had ended too would stay.
- Next: whoever changes a file of the list converts its calls and lowers its number.

### 2026-12-28T08:24Z · obj-O7-rev-421 · claimed → claimed (first slice, repaired after the review of a1633c41cdf09db76)
- Did: (1) three converted rows expect exit code 0 again (`date-zones` twice, `mutation-guard-census` once): they had read only the output. (2) The guard takes a limit only with `killSignal: "SIGKILL"` beside it: without it Node sends SIGTERM and goes on waiting. Reviewer's run: a limit of 1 s on a program that ignores SIGTERM came back after 8 s, when the program ended by itself. That adds 14 calls to the list: 194 calls in 75 files now. (3) The guard also finds `timeout: null`, a spread that follows the limit, a blocking function handed to other files by `export ... from`, and a name or a function given as a default. A template as the key is not seen.
- Acceptance: `blocking-calls-guard`, `vitest-projects`, `mutation-guard-census`, `date-zones`: green; `tsc -p packages` exit 0
- Probes: 7 mutants of the new parts of the guard; 6 killed, the last by a row that was added for it.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: none
- Open: `TSL_TEST_COMMAND` has a new value for each command. `scripts/lib/step-record.mjs` puts every `TSL_` variable into its key, and `record-key.mjs` nearly all variables: before a test that expects a reused result is converted, both have to leave this one out.
- Next: as before.

### 2026-12-28T08:25Z · obj-O7-rev-421 · claimed → claimed (first slice approved)
- Did: a1633c41cdf09db76 approved the first slice at 53ae76c17, by reading the difference and with probes of his own; he did not run the test files again.
- Next: before the gate, after the last rebase, run `tests/blocking-calls-guard.test.ts`. A number that is too high in `LEFT` is lowered; where a number would have to go up, a branch brought in a new call without a limit: convert that call, and leave the number. The status at the landing (`done` with the list, or the rest as a task of its own) is the coordinator's to say.

### 2026-12-28T08:25Z · obj-O3-rev-409 · claimed → done
- **review: approved**, the code at 53ae76c17: the helper, the guard and the 14 converted files, all read.
- **Two findings, both repaired.** Three converted rows had read only the output, so a program that ends with an error code passed. And the guard took a `timeout` alone for a limit: a program that ignores SIGTERM held the call for 8 s with a limit of 1 s. The guard asks for SIGKILL beside it now.
- **`endFamily`, tried by the reviewer:** a command that ignores SIGTERM and starts a detached child every 20 ms, the output held open. It came back after 2.2 s with a limit of 2 s, 97 processes were ended, and a child of the calling process lived on.
- **Not run by the reviewer:** the 18 test files and the mutants; the gate runs the files.
- **What is left:** the 194 calls of the guard's list are a task of their own, by the coordinator's decision; it ends when the list is empty. This replaces "whoever changes a file of the list converts its calls" in the first entry: a task does not convert calls for another one.
