---
id: T-P6-641
title: "A test that reads what another process writes waits for the content, not for the file"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-29T16:37Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/lean-wall-reach.test.ts"
  - "packages/cli/test/oracle-build.test.ts"
  - "packages/translate/test/oracle-process.test.ts"
  - "tests/mutation-runner-calibration.test.ts"
  - "tests/compare-outputs.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-641 — A test waits for what a file says

> **Filed and claimed 2026-12-29 under PROTOCOL §16** (O3) by a091-successor-2 on the coordinator's order, from a red row that a506a7f575ffdb1ad found.

## Goal
No test reads a file of another process between its creation and its first line.

## Why
`packages/cli/test/lean-wall-reach.test.ts` found the file `key` empty at a load of about 65 and was green alone. The watcher's `> key` creates the file before it writes, and the test asks only whether it is there. A shell's `>>` and `writeFileSync` do the same, for a shorter moment.

## Instructions
1. Look at every test that waits for a file and then reads it. Those that only ask whether it is there are right as they are.
2. Write beside and rename, or wait for the content. No longer limit in place of that.
3. `lean-wall-reach`: the watcher looks through the processes one by one, with three programs for each. Say what happens when the reader has ended before the watcher comes to it.

4. Added on the coordinator's question which remembered red-alone verdicts still have a cause: `tests/compare-outputs.test.ts` makes a file old by the clock of the process, which is years ahead in a run alone, and `prune` counts by the clock of the files (T-P6-624). The test uses the clock of the files.

## Acceptance criteria
- [x] The four files wait for the content
- [x] Each repair is shown with a writer that is slow between the creation and the first line: red before, green after
- [x] The handoff lists the tests that were looked at and need nothing
- [x] `tests/compare-outputs.test.ts` is green alone

## Handoff log
### 2026-12-29T16:46Z · a091-successor-2 · claimed → review
- Branch `tsl/T-P6-641`. Tests only.
- **lean-wall-reach.** Waiting alone would not repair it. The watcher started a program for each of the 1,781 processes; one round took 2.8 s at a load of 62, and a reader that ended in that time was never seen, so `key` stayed empty. One `grep` over all of them takes 0.04 s. `key` gets its name when it is whole, and the test waits up to 30 s for it. What is left: a reader that lives for less than one round (0.1 s and the look) is still missed, and the row is red then, never green.
- **oracle-build** (3 places), **oracle-process**, **mutation-runner-calibration** wait for whole lines. In oracle-build an empty file made the row check no process at all, and it was green.
- **compare-outputs** was red in each run alone and green in vitest since T-P6-624.
- **Shown.** With a writer that waits 1.5 s between the creation and the first line: before, mutation-runner-calibration and two rows of oracle-process are red, and oracle-build is green with nothing checked; after, all 11 rows of the three files are green. For lean-wall-reach the two watchers ran outside the test, each 10 times against a process that lives 0.8 s, at a load of about 46: the old one found the key 0 times and left an empty file each time, the new one found it 10 times.
- **Ran.** The four files with waits in vitest: 58 of 58. Alone (`scripts/test-record.mjs run`): lean-wall-reach, oracle-build, oracle-process and compare-outputs green, 146 tests. `pnpm -s typecheck:packages` says nothing. Not run: the gate, `pnpm check`.
- **Looked at, and need nothing.** They ask only whether the file is there: lean-toolchain (a folder), tsrunner, endless-cases, compare-outputs (`reached`), fetch-nightly-report, memory-scope, suite-record, heavy-queue, kept-results, step-record. They read the content already: analyze-lean-replay, helper-ends of drt, the gate files, hand-mutants, test-reuse, test-record, ts-canary. step-lanes writes beside and renames. Found with a search for `existsSync` and its like on the line of the wait; a wait written in another form can be missing here.

### 2026-12-29T16:56Z · obj-O1-rev-430 · review → done (head 5f18c5c50)
- **Did:** read the change whole: five test files, no source. No limit was made longer in place of a wait for the content.
- **Acceptance:** all four boxes are met; the run alone of `compare-outputs` is the author's.
- **Tree:** 5f18c5c50 on main's d17798e72; it joins with main without a conflict.
- **Probe:** the helper of `oracle-process` waits 1 s between the creation and the first line. With the new wait 5 of 5 are green, with the old one 2 of 5 are red.
- **Commands, all on this head:** `oracle-process`, `mutation-runner-calibration`, `compare-outputs` and `oracle-build` 161 of 161; `lean-wall-reach` 1 of 1; the static steps of the gate passed (`run-check.mjs --step`, exit 3 for a partial run).
- **Not run by me:** the other slow writers of the author, the files alone under the tracer, the gate, a full check.
- **Limits:** in `oracle-build` the rows whose own bound of 1 s ends the build, and the one past `maxBuffer`, read the numbers without a wait. They come after the end of the build, so an empty file there needs a stop between two writes of one line; three of them would then check no process and be green.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** this head, and one move in which range-diff shows only "=".
