---
id: T-P6-495
title: "64 calls in 25 test files still start a command without a limit"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-28T11:57Z
size: M
priority: normal
depends_on: [T-P6-486, T-P6-506, T-P6-507, T-P6-666]
human_gate: null
touches:
  - "tests/**"
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/gate-rules.mjs"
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
> **Two slices are tasks of their own** (the gate lands only a task that is `done`): T-P6-506, the two key scripts, and T-P6-507, the 35 calls in the 15 files that no open branch changed. This task has the 64 calls in the other 25 files, and `ps`. It goes on after T-P6-493, T-P6-479 and T-P6-499 have landed.

## Goal
The list `LEFT` in `tests/blocking-calls-guard.test.ts` is empty: no test starts a command that can hold the run for good.

## Why
T-P6-483 brought the helper `runCommand` (`tests/support/run-command.mjs`) and the guard, T-P6-486 the function `outputOf` and the calls of 27 files. 113 calls in 44 files are left, all in files that open branches changed at the time. This task owns them; other tasks do not convert them on the way. Until the list is empty the guard refuses each additional call, in the files of the list too: a number of `LEFT` only falls.

## Instructions
1 went to T-P6-506. With it, one half sentence is left: the comment above `runEnvironment` in `scripts/lib/test-record.mjs` names the variable as the exception, once T-P6-493 has landed (the review of T-P6-506).

1. First the variable. `runCommand` gives each command `TSL_TEST_COMMAND` with a new value. `scripts/lib/step-record.mjs` puts every `TSL_` variable into its key (but for `SCHEDULING`), and `scripts/lib/record-key.mjs` nearly every variable (but for `SESSION_ENV`). Both leave this one out, with a row each: two runs that differ only in it have the same key. Look at `scripts/lib/test-record.mjs` too, which reads `SESSION_ENV`: what it leaves out of the key it also takes away from the run, and the variable has to reach the children, or the helper no longer finds what a killed command had started.
2. Then the calls that start Node or the CLI, then git, then the small system programs (`chmod` and `mkdir` can be the functions of `node:fs`).
3. Files that open branches hold come after those have landed.
4. A converted row still refuses what it refused before: `execFileSync` threw for every exit code but 0, `runCommand` answers it. The review of T-P6-483 found three rows that had read only the output.
5. A limit is longer than what the command takes on a full machine, and shorter than the limit of its row where there is one.
6. The number of a converted file is lowered in `LEFT` in the same commit. No number is raised.
7. At each call, look for a limit inside a `catch` that has an answer of its own: there a command that was killed at its limit passes for an answer. One is known, from the review of T-P6-483, and is no longer in `LEFT` once that task has landed: `running` in `packages/cli/test/helper-ends.test.ts` takes every failure of `ps` for "not running", which is what its rows want to hear.

## Amendment, 2026-12-29T22:51Z (obj-O7-rev-421)
A third slice is a task of its own, T-P6-666: 23 calls in the 16 files that no open task holds, and `ps` in `helper-ends.test.ts`. This task keeps the 38 calls in the 11 files that others hold: `lean-toolchain`, `pipeline`, `gate`, `gate-table`, `heavy-queue`, `mutation-scope`, `step-record`, `suite-record`, `gate-world`, `test-record`, `test-reuse`. The half sentence in `scripts/lib/test-record.mjs` lands together with another change of that file: its text is in the key of every test record, so a change of it alone would make every test run again.

## Amendment, 2026-12-31T08:37Z (obj-O7-rev-421)
A fourth slice is a task of its own, T-P6-776: 21 calls in 7 files. This task keeps 17 calls in 4 files (`lean-toolchain`, `gate-table`, `heavy-queue`, `test-reuse`) until T-P6-749, 760, 765 and 775 are on main, and the half sentence in `scripts/lib/test-record.mjs`, which lands with T-P6-630.

## Amendment, 2026-12-31 (obj-O7-rev-421)
`scripts/lib/gate-rules.mjs` is added to the touches for one row of `SOURCE_ROWS` (allowed by the coordinator, told by place 1): a row of `tests/gate-table.test.ts` reads a folder itself and no longer starts `ls`, so it is one that only reads sources, and `tests/source-rows-guard.test.ts` asks that a first check of the gate runs it.

## Acceptance criteria
- [x] `LEFT` is empty, and is gone from the guard
- [x] A `ps` that is killed at its limit does not count as "not running" in `packages/cli/test/helper-ends.test.ts`
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T17:08Z · obj-O7-rev-421 · claimed → review
- Did: the last 17 calls, in `lean-toolchain`, `gate-table`, `heavy-queue` and `test-reuse`, have a limit or start no command any more. `LEFT` and its `compare` are gone from `tests/blocking-calls-guard.test.ts`: the guard refuses each call without a limit, in every file.
- `ps` in `packages/cli/test/helper-ends.test.ts`: read, not changed here. It goes through `runCommand` with a limit of 60 s, which throws when the limit ends it, so that is no "not running". The half sentence in `scripts/lib/test-record.mjs` came with T-P6-630.
- Acceptance:
  - before the rebase, `npx vitest run` of the five files, exit 0, 449 passed: guard 37, gate-table 59, heavy-queue 63, lean-toolchain 173, test-reuse 117.
  - on 92d843b44: `pnpm typecheck:packages` exit 0; `node scripts/check-test-types.mjs` exit 0; `check-plan.mjs --touches-diff T-P6-495` exit 0 (5 paths, all inside); `node scripts/affected-tests.mjs --run` exit 0; the record of each of the five files, exit 0; `check-gate-readers` exit 0 (1278 of 1278 test files); `gate.mjs --only static-steps` and `--only source-readers` green.
- Tree: 489ba5f0c79143a139ed27e6b32cf8e6abb7dac2 (92d843b44, before this entry); base 5d6147004.
- Baseline-only: no
- Probes: 3 hand mutants of the guard and the calls (a limit taken away, a new call without one), 3 killed, before the rebase.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: commit 92d843b44
- Deviations: 1. `heavy()` in `tests/heavy-queue.test.ts` keeps `spawnSync`, with a limit, `SIGKILL` and a throw of `result.error`: heavy.mjs ends by the signal of its command, which some rows ask for and for which `runCommand` would throw. 2. `pnpm check` is deferred to the sentinel (PROTOCOL §9.2).
- Open: none
- Next: three calls in the four files are direct ones with a limit and `SIGKILL`, and not `runCommand`: `heavy()` in `heavy-queue`, changed here, and two from before, `check` in `test-reuse` (120 s; an empty output is red) and the build of `L` in `lean-toolchain` (60 s; `execFileSync` throws). The review looks at `heavy()` first.

### 2026-12-31T17:17Z · obj-O7-rev-421 · review → review (change asked by the review)
- Did: with `LEFT` gone, a scan of the guard that finds nothing passed. `files` and `found` take a root, and one new row runs them on a temporary folder: the file and line of each bare call, and none for a call with a limit, a file under `src` or the helper itself.
- Acceptance: on 7bcd3b789, `npx vitest run tests/blocking-calls-guard.test.ts` exit 0, 38 passed; `node scripts/check-test-types.mjs` exit 0. The gates of the entry above were not run again: one test file changed.
- Probes: 4 hand mutants, 4 killed by the new row: the two of the review (the test for a name turned round; the lines thrown away), the root not used for reading, no files of packages.
- Next: the reviewer's `done`.

### 2026-12-31T17:25Z · obj-O7 · review → done (head 4802777eb)
- **Verdict:** approved after one change. With `LEFT` gone, the guard was green when its scan found nothing. The new row runs the scan on a folder of its own and expects the file and line of each bare call; the two mutants of mine that had survived are red on it.
- **The converted calls:** a command that is ended by a signal, or at its limit, throws now, where `lean-toolchain` had answered -1 and `heavy-queue` had no limit. `gonePid` gives the number of a process that has ended, as before. The step list of `gate-table` is sorted, as `ls` did it.
- **The three direct calls that stay** are right: `heavy()` has to see the signal and throws at its limit, `check` in `test-reuse` is red without an output, and the build of `L` throws.
- **Run by me, all green:** the guard, 38 of 38, on 4802777eb; on 979151a81, which has the same four other files, `gate-table` 59, `lean-toolchain` 173 and `heavy-queue` 63. A bare `spawnSync` put back into `test-reuse` is found.
- **`test-reuse`:** the two rows that changed are green on 4802777eb. The whole file has no result from me: my own limit of 560 s ended it at a load of about 100. The author had 117 green before the rebase; the gate runs it.
- **Not run by me:** the gates. After 92d843b44 only the guard's test file changed, and nobody has run `source-readers` and `static-steps` since. `pnpm check`: the sentinel (PROTOCOL §9.2).
- **Open:** nothing.

### 2026-12-31T17:33Z · obj-O7 · the `done` holds for 2c657b121
- The gate found `tests/source-rows-guard.test.ts` red: the row of `gate-table` that lists the check-steps reads the folder itself since this task, so a first check has to run it. 2c657b121 names it in `SOURCE_ROWS` of `gate-rules.mjs` (allowed by the coordinator); the text is that of one row only.
- Run by me on 2c657b121, all green: `source-rows-guard` 54, `gate-table` 59, `vitest-projects` 13. `check-gate-readers.mjs --any` was run by the author, exit 0.
