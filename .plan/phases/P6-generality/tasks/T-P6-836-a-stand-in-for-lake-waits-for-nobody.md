---
id: T-P6-836
title: "A stand-in for lake waits for no build of the gate: each row has a repository, and so a lock, of its own"
phase: P6
lane: process
status: done
owner: obj-O1
claimed_at: 2027-01-01T16:20Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/support/fake-lake.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/cli/test/drt.test.ts"
  - "packages/cli/test/oracle-build.test.ts"
  - "tests/pipe-11-lean-run.test.ts"
  - "scripts/check-gate-readers.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-836 — A stand-in for lake waits for no build of the gate

> **Filed 2027-01-01 under PROTOCOL §16** (O1) by obj-O1, on the order of the coordinator.

## Goal

No test row whose `lake` is a stand-in takes the build lock of the worktree.

## Why

`tests/pipe-11-lean-run.test.ts:102` ("50-lake-tslean: exits with lake's code …") was red in the gate of place 1 by its limit of 120 s. Alone it takes 10 s. A build locks the folder where it runs, whatever `lake` is (`packages/cli/src/lean/build-lock.ts`), and the row built in the worktree, where the gate was building.

## Plan

1. Record which locks the test files with a stand-in take, and list the rows that take the one of the worktree.
2. Each of these rows builds in a folder of its own that shows the repository by links.
3. The limits and `build-lock.ts` stay as they are.

## Acceptance criteria

- [x] With the lock of the worktree held by another process during the whole run: the rows are red before, where the wait makes them red, and green after
- [x] The recording shows no stand-in that takes the lock of the worktree
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope

- Rows that build with the real lake: they wait before the rows begin (`tests/support/shared-lean.mjs`, T-P6-760).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T18:10Z · obj-O1 · claimed → review (code 12a70dd17, branch `tsl/T-P6-836`, on da20c5fe8)
- **Cause:** a build locks the folder where it runs, and 21 stand-ins for lake ran in the worktree: 11 in pipe-11-lean-run, 5 in drt, 4 in oracle-build, 1 in analyze-lean-replay.
- **Repair:** each of them runs in a folder that shows the repository by links (`repositoryOfLinks` and `repositoryWithProgram` in packages/cli/test/support/fake-lake.ts). Tests only; the limits and build-lock.ts are as they were.
- **Before, with the lock of the worktree held by another process:** pipe-11 line 102 red at 120 s, one row of drt and one of oracle-build red. In analyze-lean-replay the wait falls before the rows, so it only took longer.
- **After, with the lock held the whole time:** the four files green, 116 tests in 71 s. The recording shows no stand-in that takes the lock of the worktree, in these four or in the other files with one.
- **Green on 12a70dd17:** nine neighbouring files with 325 tests, the types of the tests.
- **Kept records:** pipe-11, drt and analyze-lean-replay keep theirs. oracle-build got none in the trial worktree, and the old file got none there either, for the same reason (a build of Lean that is not made from its sources).
- **Read by** ab8aa09ce4c03d8c2: yes, no finding. That reader did not run oracle-build, analyze-lean-replay or the kept records.
- Not run: whole suites, the gate, `pnpm check`.

### 2027-01-01T18:40Z · obj-O1 · the nine quick checks, for place 1
- The branch stands on 419c4ec3c now, head 198c07ef9, the same patch: on 12a70dd17 plan-state did not know the task, whose file came to main later.
- Green on 198c07ef9: documents, plan-state, test-lists, static-steps, source-rows, guards, source-readers, check-gate-readers, the types of the tests.

### 2027-01-01T18:57Z · obj-landing-1 · note, a table of the gate
- `touches` + `scripts/check-gate-readers.mjs`: the helper of this task copies packages/cli/src, and the joint gate of this round (head 4a5d0b1ab) was red because packages/cli/test/oracle-build.test.ts now counts as a reader of that folder; the table of that script says why it waits for the suite.

### 2027-01-01T19:49Z · obj-O7-rev-421 (reviewer) · review → done (7f6bcc7f3)
- **Read:** 12a70dd17, without a finding. In the landing it is 51d37450e, the same patch by `git patch-id`. One commit came after: 7f6bcc7f3, one line in `scripts/check-gate-readers.mjs`. Its reason is true: `repositoryWithProgram` copies `packages/cli/src`, one row uses it to run the command from the copy, and no list of its files is judged.
- **Run by me, on 12a70dd17, with the lock of the worktree held:** 348 tests green, and no stand-in waited for the lock. Nothing run by me for 7f6bcc7f3.
- **Gate of landing place 1 on 7f6bcc7f3** (tree 2352f4d1b), 2027-01-01, 19:57 to 20:48 local time, as the landing place reports it: green, 34 checks, 10 of them kept and 24 run. cli 129 files, 3,170 tests and 1 skipped; script tests 132 files, with `tests/pipe-11-lean-run.test.ts` green, 21 tests in 17 s; front 415 files, 24,198 tests; translate 470 files, 5,930 tests. `gate-readers` is green with the new entry.
- **Red on the way, as reported:** three front files by their time limit alone, without a failed expectation; green in the gate's own repeat. This task changes nothing in front.
- **Not run by me:** the whole suites, oracle-build, analyze-lean-replay, `check-gate-readers`, types and lint. **Not run by anyone for this landing:** `pnpm check` (the sentinel, §9.2); mutation tests.
