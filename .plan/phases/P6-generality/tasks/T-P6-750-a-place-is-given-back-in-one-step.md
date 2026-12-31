---
id: T-P6-750
title: "A run of the queue does not die when another one takes a place at the moment it is given back"
phase: P6
lane: process
status: done
owner: obj-O7
claimed_at: 2026-12-30T23:59Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/check-slots.mjs"
  - "tests/check-slots.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-750 — A place of the queue is given back in one step

> **Filed 2026-12-30T23:59Z under PROTOCOL §16** (O7) on the coordinator's order, from a red row in main's complete run on 3a0486f44.

## Goal
A run of `heavy.mjs` starts its command, and ends with the result of it, whatever other runs do to the queue at that moment.

## Why
`tests/heavy-queue.test.ts`, "many waiters that find the same free place never admit more than the limit", was red after 2,078 ms.

`release` of `scripts/lib/check-slots.mjs` removed the folder of a place where it stood: first `owner.json`, then the folder. A rename onto an empty folder succeeds, so another run could take the place in between. The removal then ended with ENOTEMPTY, which `force: true` does not hide, and the run that gave the place back died. The inner gate, which each waiter holds for a moment before it is admitted, is given back the most often: a run that died there never started its command. The code is as old as the places themselves (T-TRK-02).

The row with the output of each run kept was red in 1 of 25 rounds on main: 14 lines in place of 16, a peak of 4, one exit code 1 with ENOTEMPTY at `gate/slot-0`. The queue never admitted too many.

A run that was killed between the two steps left an empty `slot-suite-0`. Its owner cannot be read, so it counted as live, and nothing cleared it until another run took that name (found by the reviewer).

## Scope
1. The folder is moved to a name of its own first, which frees the place in one step, and is removed there.
2. A run that is killed between the two leaves that folder: it is no place and no waiter, and the next run removes it.
3. The other places where a lock, a place or a record is given back are looked through for the same pattern.

## Acceptance criteria
- [x] A row: another process takes the place at the moment of the release, and the release does not throw; red before the change.
- [x] A row: a run killed between the two steps leaves no place taken and no waiter, and the next run clears the folder.
- [x] The log says for each other lock, place and record whether it can meet this.

## Log

### 2026-12-31T00:06Z · obj-O7 · claimed → review
- `free` of `check-slots.mjs` renames the folder of the place to `.tmp-<pid>-…` and removes it there. `release` calls it, for the places and for the inner gate.
- That name is neither a place nor a waiter, and `reapStaleSlots` already removes such folders of a process that is gone.

**Other locks, places and records** (criterion 3; the reviewer looked through them as well)

| gives back | can it meet this? |
|---|---|
| `output-baseline.mjs`, `run-check.mjs`, the inner gate | they use `acquireSlot`: repaired with it |
| a ticket `wait-…` | nobody moves onto it. A run killed while it removes its ticket leaves an empty folder that blocks nobody and that nothing clears; left as it is |
| `main-lock.mjs` | not this: it takes the lock with `mkdir`, which refuses an empty folder too. But a process killed between the folder and its owner leaves a lock that nobody may take over: a task of its own |
| `test-record.mjs`, `dropRecord` and `writeRecord` | yes, both can end with an error. That file is in the key of every test record, so it is repaired in T-P6-718, which changes it anyway |
| records of steps and suites, the marks, `gate.mjs`, the lock of `gate-together.mjs` | they are files, replaced or removed in one step |
| `build-store.ts`, `kept-library.ts` | the first catches the error, which costs a build at most; the second moves the folder away first already |

**Rounds of the red row**, with the output of each run kept: 1 of 25 red on main (load 92), 0 of 60 with the repair (load 80 to 86, 20 of them beside 16 busy processes). At 1 in 25 this alone could be luck, about one time in eleven. The proof is the new row: red in 3 of 3 runs with the old code, within three releases, and green for 200 releases now.

**Mistakes made on purpose**, each red: the removal at its place; the reaper leaves the folder; the folder moved to a name that counts as a place, or as a waiter.

**A limit:** all worktrees share one queue. A run from a branch without this commit still gives its place back the old way and can still die itself, until that branch is rebased.

**Main's own red run** on 3a0486f44 had not ended, so its assertion text is not compared yet.

**Run on 182462359, green:** static-steps and source-readers; types of the tests; `check-slots.test.ts` with its record (22 rows); `check-gate-readers` (1,231 of 1,232 test files have a record that counts). **Not run by me to the end:** `affected-tests.mjs --run`, stopped for this handoff before the first file had ended, and started again on this head. **Not run:** the full check.
**For the landing:** `check-slots.mjs` is in the key of no test record; 72 of 1,248 test files read it and run once more.

### 2026-12-31T00:06Z · obj-O1-rev-430 · review → done (head 86bc8e27b)
  - **Did:** read the change, the whole of `check-slots.mjs`, and the places where `heavy.mjs` gives its slot back; looked through the other locks and stores for the same two steps. Approved.
  - **Acceptance:** all three criteria are met. The author found one place that I had missed: `dropRecord` and `writeRecord` of `test-record.mjs`, repaired in T-P6-718. Whole suites: in the gate.
  - **Tree:** 182462359 on 6f992d0ae, own worktree; 86bc8e27b changes the task file only.
  - **Probes:** both new rows with main's `check-slots.mjs`: red, the first in round 18 with ENOTEMPTY, the second with an empty `slot-suite-0` left; green with the repair. Three processes that take and give back one name for 4 s: about 14,000 times ENOTEMPTY in 98,000 rounds with the removal at its place, none with the rename first. Four processes that clear the same 20,000 folders at once: no error. No mistake planted.
  - **Commands:** on 182462359: check-slots, heavy-queue, heavy-guards, blocking-calls-guard, script-limits, handed-over and run-check-known-failures, 248 tests, exit 0. Static steps: the partial run passed.
  - **By the author, not repeated by me:** source-readers, check-gate-readers (1,231 of 1,232 test files with a record), the rounds of the red row, the four mistakes made on purpose. `affected-tests.mjs --run` had not ended when I wrote this; the author reports a red file to the landing place.
  - **Not run by me:** the whole suites; `pnpm check`.
  - **Limits:** between `findHeld` and the rename the name could have another holder, if a reaper had wrongly taken the place away at that moment; the removal had the same gap. A branch without this commit gives back the old way.
  - **Recordings, regenerated artifacts, flakes, baseline-only:** none.
  - **Valid for:** 86bc8e27b, and each rebase of it whose range-diff shows only equal commits.
