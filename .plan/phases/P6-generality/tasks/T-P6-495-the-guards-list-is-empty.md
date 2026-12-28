---
id: T-P6-495
title: "113 calls in 44 test files still start a command without a limit"
phase: P6
lane: process
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-28T11:57Z
size: M
priority: normal
depends_on: [T-P6-486]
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

# T-P6-495 — The list of the guard is empty

> **Filed 2026-12-28T10:04Z under PROTOCOL §16** by obj-O7-rev-421, on the coordinator's order, a slice of O3: what the first slice of T-P6-486 left. **Assigned to obj-O7-rev-421.**
>
> **Claimed; slices** (the coordinator's order). First the two key scripts, in a commit and on a branch of their own: the change ends every test record once, as T-P6-493 does, so both land in one gate or directly one after the other. Then the files that no open branch changes, which may land earlier. The rest after T-P6-493, T-P6-479 and T-P6-499 have landed.

## Goal
The list `LEFT` in `tests/blocking-calls-guard.test.ts` is empty: no test starts a command that can hold the run for good.

## Why
T-P6-483 brought the helper `runCommand` (`tests/support/run-command.mjs`) and the guard, T-P6-486 the function `outputOf` and the calls of 27 files. 113 calls in 44 files are left, all in files that open branches changed at the time. This task owns them; other tasks do not convert them on the way. Until the list is empty the guard refuses each additional call, in the files of the list too: a number of `LEFT` only falls.

## Instructions
1. First the variable. `runCommand` gives each command `TSL_TEST_COMMAND` with a new value. `scripts/lib/step-record.mjs` puts every `TSL_` variable into its key (but for `SCHEDULING`), and `scripts/lib/record-key.mjs` nearly every variable (but for `SESSION_ENV`). Both leave this one out, with a row each: two runs that differ only in it have the same key. Look at `scripts/lib/test-record.mjs` too, which reads `SESSION_ENV`: what it leaves out of the key it also takes away from the run, and the variable has to reach the children, or the helper no longer finds what a killed command had started.
2. Then the calls that start Node or the CLI, then git, then the small system programs (`chmod` and `mkdir` can be the functions of `node:fs`).
3. Files that open branches hold come after those have landed.
4. A converted row still refuses what it refused before: `execFileSync` threw for every exit code but 0, `runCommand` answers it. The review of T-P6-483 found three rows that had read only the output.
5. A limit is longer than what the command takes on a full machine, and shorter than the limit of its row where there is one.
6. The number of a converted file is lowered in `LEFT` in the same commit. No number is raised.
7. At each call, look for a limit inside a `catch` that has an answer of its own: there a command that was killed at its limit passes for an answer. One is known, from the review of T-P6-483, and is no longer in `LEFT` once that task has landed: `running` in `packages/cli/test/helper-ends.test.ts` takes every failure of `ps` for "not running", which is what its rows want to hear.

## Acceptance criteria
- [ ] Two runs that differ only in `TSL_TEST_COMMAND` have the same key in both scripts, and a test that is run under a record still ends what a killed command had started
- [ ] `LEFT` is empty, and is gone from the guard
- [ ] A `ps` that is killed at its limit does not count as "not running" in `packages/cli/test/helper-ends.test.ts`
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
