---
id: T-P6-486
title: "The calls without a limit in the 27 test files that no open branch changes"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-28T09:52Z
size: M
priority: normal
depends_on: [T-P6-483]
human_gate: null
touches:
  - "scripts/lib/record-key.mjs"
  - "scripts/lib/step-record.mjs"
  - "tests/**"
  - "packages/*/test/**"
  - "features/step-definitions/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-486 — 27 files less on the list of the guard

> **Filed 2026-12-28T08:26Z under PROTOCOL §16** by obj-O7-rev-421, on the coordinator's order, a slice of O3: what T-P6-483 left. **Assigned to obj-O7-rev-421.**
>
> **One slice, by the coordinator's decision; the rest is T-P6-495.** The 27 files of the list that no open branch changes, and one more function of the helper, `outputOf`, for a command that has to succeed. The two key scripts wait, because the second train changes `record-key.mjs`; they come with T-P6-495, before the tests that expect a reused result, and so do the other files. Reviewer: a1633c41cdf09db76.

## Goal
The 27 files are off the list `LEFT` in `tests/blocking-calls-guard.test.ts`: no test in them starts a command that can hold the run for good.

## Why
T-P6-483 brought the helper `runCommand` (`tests/support/run-command.mjs`), the guard, and the calls of 14 files. 194 calls in 75 files are left. This task owns them; other tasks do not convert them on the way.

## Instructions
1 and the held files of 3 went to T-P6-495.

1. First the variable. `runCommand` gives each command `TSL_TEST_COMMAND` with a new value. `scripts/lib/step-record.mjs` puts every `TSL_` variable into its key (but for `SCHEDULING`), and `scripts/lib/record-key.mjs` nearly every variable (but for `SESSION_ENV`). Both leave this one out, with a row each: two runs that differ only in it have the same key. Look at `scripts/lib/test-record.mjs` too, which reads `SESSION_ENV`: what it leaves out of the key it also takes away from the run, and the variable has to reach the children, or the helper no longer finds what a killed command had started.
2. Then the calls that start Node or the CLI, then git, then the small system programs (`chmod` and `mkdir` can be the functions of `node:fs`).
3. Files that open branches hold come after those have landed.
4. A converted row still refuses what it refused before: `execFileSync` threw for every exit code but 0, `runCommand` answers it. The review of T-P6-483 found three rows that had read only the output.
5. A limit is longer than what the command takes on a full machine, and shorter than the limit of its row where there is one.
6. The number of a converted file is lowered in `LEFT` in the same commit. No number is raised.
7. At each call, look for a limit inside a `catch` that has an answer of its own: there a command that was killed at its limit passes for an answer. One is known, from the review of T-P6-483, and is no longer in `LEFT` once that task has landed: `running` in `packages/cli/test/helper-ends.test.ts` takes every failure of `ps` for "not running", which is what its rows want to hear.

## Acceptance criteria
- [x] The 27 files are no longer in `LEFT`, and no number of the others is raised
- [x] A command that has to succeed throws for any other exit code, and when it is killed
- [x] In these files no command that was killed at its limit passes for an answer inside a `catch`
- [x] The guard refuses an additional call in a file of the list too
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T10:03Z · obj-O7-rev-421 · claimed → review (first slice)
- **Tree:** `tsl/T-P6-486-no-call-left`, code 4ec297f90.
- Did: the 27 files of the list that no open branch changes, 74 calls. The list goes from 187 calls in 71 files to 113 in 44.
- `outputOf` in `tests/support/run-command.mjs`: the stdout of a command that has to succeed. Any other exit code throws, with the command and what it wrote; `execFileSync` did the same. `input` may be bytes now.
- Six calls keep `spawnSync` or `execFileSync` with `timeout` and SIGKILL: their rows need the process id, or bytes as output. `chmod` and `mkdir` are functions of `node:fs`.
- **A limit inside a `catch`:** looked at in each file. The two `running` of `packages/drt/test/helper-ends.test.ts` and `packages/translate/test/oracle-process.test.ts` took a failed `ps` for "not running", as did `childrenOf` and the `read` of `mutation-runner.test.ts`; a killed command throws there now. The one in `packages/cli/test/helper-ends.test.ts` is open: other branches change that file.
- Stricter than before: two rows of `compile-cache.test.ts` and one `cp` of `compare-outputs.test.ts` want exit code 0, and one row of `load-flakes.test.ts` wants 1.
- Tests: all changed files that start no Stryker are green, also `mutation-gate` and the 25 rows of `mutation-incremental` that start none (with `TSL_CHECK_PROFILE=local`). Two rows of `run-check-known-failures` were red on the way, because they read the old field; repaired. Two mutants of `outputOf` killed.
- **Not run:** `mutation-ledger`, `mutation-runner`, `mutation-timeouts` and four rows of `mutation-incremental`. They start Stryker, which D-21 defers. Their types were compared with main: no new error. The rest of their change was read only.
- Open: the two key scripts, which come before the tests that expect a reused result, and 44 files that open branches change.

### 2026-12-28T10:04Z · obj-O3-rev-409 · review → done
- **Head reviewed:** f0754e3d4; its code commit da36ec72f is equal to 4ec297f90 (range-diff), and the last commit changes a comment.
- Read each converted call: environment, input, folder and expected exit code are as before. What keeps `spawnSync` or `execFileSync` has a limit and SIGKILL. `outputOf` throws for every end but exit code 0. No `catch` of these files takes a killed command for an answer.
- Ran: `blocking-calls-guard`, `run-command`, `check-extract-callers`, `oracle-process`, 60 green.
- **Not run, by the author or by me:** `mutation-ledger`, `mutation-runner`, `mutation-timeouts` and the four Stryker rows of `mutation-incremental` (D-21). They load, 182 tests are collected, and their change was read only. The first run after D-21 ends looks at them.
