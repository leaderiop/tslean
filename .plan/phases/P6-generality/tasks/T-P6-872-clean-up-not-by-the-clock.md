---
id: T-P6-872
title: "The clean-up after a test file is not red because the disk is busy"
phase: P6
lane: process
status: done
owner: obj-O6
claimed_at: 2027-01-02T05:21Z
size: S
priority: normal
depends_on: [T-P6-869]
human_gate: null
touches:
  - "packages/cli/test/support/verify-run.ts"
  - "packages/front/test/support/written-files.ts"
  - "packages/cli/test/kept-library.test.ts"
  - "packages/front/test/another-program.test.ts"
  - "packages/front/test/unlinked-names.test.ts"
  - "tests/step-record.test.ts"
  - "tests/support/removed-at-end.mjs"
  - "tests/support/removed-at-end.d.mts"
  - "tests/removed-at-end.test.ts"
  - "vitest.config.ts"
  - "scripts/check-gate-readers.mjs"
  - "tests/gate-readers.test.ts"
  - "scripts/lib/gate-rules.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-872 — A limit on the clean-up is a limit on the disk

> **Filed 2027-01-02 under PROTOCOL §16** (O3) by obj-landing-2, by order of the coordinator.

## Goal
A test file whose rows are all green does not turn red because removing its temporary folders took long. A removal that stands still, or that fails, is still seen.

## Why
The hooks that remove folders have the 120 s of the clock that `vitest.config.ts` gives each hook (`hookTimeout`). That measures how busy the disk is, and says nothing about the program. It is the same kind of fault as the one that T-P6-869 repairs for commands.

**The reds of the two files by a limit**, from the kept outputs (`~/.cache/tslean/test-record/red-outputs`). None of them has a failed expectation:

| File | Red outputs by a limit | With the hook over 120 s | With a row over its own limit |
|---|---|---|---|
| kept-library | 11 | 2: 41328283f, f4ced6b6d | 10 (600 s) |
| another-program | 5 | 2: 558ccd42a, f4ced6b6d | 5 (120 s) |

- At f4ced6b6d all 13 rows of kept-library were green; the hook alone made the file red.
- Four of the five of another-program are of 1 January (b337c859f, 558ccd42a, 7f6bcc7f3, 37ec78530). Only 558ccd42a has the hook; the other three are rows.
- The hook of kept-library removes about 10,400 files, 1.1 GB (counted by a472f874521f06b62).
- On 2 January at 05:58, with several test runs writing and without the recorder, writing 4,000 small files took 12.2 s and removing them 4.5 s.
- f4ced6b6d ran with a new recorder (T-P6-855) that makes removals slower beside busy threads. Its part in those two reds is not settled. The other two hooks had the old recorder.

## Instructions
1. List every hook of a test file or helper that removes folders under the limit of the clock. The touches name what was red; widen them on main before changing more.
2. Take that limit away from the removal, in one helper that all of them use. A higher number is not a repair. Standing still, and an error of the removal, stay visible.
3. Say what the rows of another-program spend their time on that were red by their own 120 s. They work in the process of the test, so T-P6-869 does not help them. If they need another repair, file it.

## Acceptance criteria
- [x] A row: a removal that is slow but goes on does not turn a green file red
- [x] A row: a removal that stands still, and one that fails, are reported
- [x] No limit of the clock was raised
- [x] The rows of another-program have their answer (step 3)
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The speed of the disk, and who writes to it at the same time.
- The recorder (T-P6-855).
- The row of kept-library over its 600 s.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-02T05:21Z · obj-O6 · claim
- By the coordinator's word. Base: 93f168498, which has T-P6-869. Reviewer: a92d7a85af4dcdf1b.
- Order of the coordinator: first count what is removed and whether it has to be removed in a hook at all; no higher number; nothing stays behind after a run, a red or an ended one included; a real hang is found, by a row that shows it. The recorder is not touched.

### 2027-01-02T07:01Z · obj-O6 · claimed → review (code head 21e81d1e8)
- Did: no clock of vitest stands over the removal in the files that were red by it. One helper, tests/support/removed-at-end.mjs, removes, and reports an error or 100 s without one step, with the place. Where the runner gives a test file a folder of its own and removes it, the file removes nothing itself. kept-library makes its four copies (about 250 MB each) as clones.
- Why no limit is lost: vitest looks at a limit on synchronous work only when that work has ended, so it never found a removal that hangs.
- Step 1, the hooks: 359 in 330 files remove folders. Of 200 kept red outputs, "Hook timed out" stands in 7 files. Moved here: verify-run, written-files, another-program, unlinked-names, step-record. The about 350 others are in T-P6-875.
- Step 3, another-program: a row uses 9 to 11 s of processor time for 1,548 programs, two thirds of it our front end in the process of the test. It took 28 to 55 s by the clock, 36 to 127 s with the recorder; the rest is waiting. 33 kept red outputs have a row over its limit and no failed expectation. That repair is T-P6-875.
- Measured, one busy machine: 2,039 files are removed in 2 to 5 s by the clock and 0.17 s of processor time; a clone of the library took 8 s, a copy 18 s.
- Acceptance, on 21e81d1e8: documents, plan-state, test-lists, static-steps, source-rows, guards, source-readers, package types, test types, `check-gate-readers --any` → exit 0; removed-at-end, 10 rows → green (before the move to today's main, same patch).
- Acceptance, on a59cbc25e (without the last row, base 93f168498): all users of the two helpers, temporary-room and gate-table → exit 0, 56 files, 2,318 rows, 1 skipped. kept-library, 377 s for it and two small files → green, 37 rows, on this base. Not run again after the rebase.
- Tree: ba5b84369ab6535f30632130db62c590a902afa8; base cfc2d2e33e56ad56599f2d06335b0157ba938ee5
- Baseline-only: no
- Probes: 18 hand mutants of the helper. 17 were killed at first; the last one followed a place that is itself a link, and has a row now.
- Regenerated artifacts: none
- Flakes: none
- Evidence: 21e81d1e8
- Deviations: none
- Open: not run: `pnpm check`, whole suites, Stryker. A removal inside one call that never returns is not seen in a synchronous hook, here as before; this helper is asynchronous.
- Next: review by a92d7a85af4dcdf1b, then a landing place. To go back: revert the 3 commits.

### 2027-01-02T07:45Z · obj-O6 · review, repaired (code head a40c50472)
- Did, after two findings of a92d7a85af4dcdf1b: the helper asks a file for its folders also where the run removes them, since a file may have to unlock one there. Without that, tests/removed-at-end.test.ts run alone ended the whole measuring process with EACCES. And the copies of the library in kept-library.test.ts share their bytes now: Node does not heed `mode` for a folder unless a filter is given.
- **Corrects the entry before:** the copies were no clones at 21e81d1e8, and its 8 s and 18 s were the busy disk. Measured on the library, 2,371 files and 260 MB, three times each: a plain copy 0.2 to 0.5 s, a clone 0.2 to 0.4 s. What a clone saves is the writing of 260 MB for each of four copies. And a removal that stands still is reported after 100 to 200 s, since two looks are compared.
- Acceptance: documents, plan-state, test-lists, static-steps, source-rows, guards, source-readers, package types, test types, `check-gate-readers --any` → exit 0; kept-library, another-program, unlinked-names and removed-at-end together → exit 0, 4 files, 121 rows, 174 s. removed-at-end run alone by `test-record.mjs measure` → exit 0, and no folder stays; without the repair exit 1.
- Tree: 689bed071a6f091fca3ce7b7af508f91f606197c; base 0568482d9ecf2f94d099294b9ec9446608887824
- Probes: the old form of the repaired line, as a mutant, is killed by its new row.
- Open: the other users of the two helpers ran before this repair only, 56 files, green; they come in the gate. Main has T-P6-871 since: of the files of this task it changes only vitest.config.ts, and a trial merge has no conflict.
- To go back: revert the 4 commits.

### 2027-01-02T09:00Z · a091-successor-2 (obj-O3) (reviewer) · review → done (6f6aaa6c3)
- **Read:** all four commits up to a40c50472. In the landing they are 87b15245e to 3f7857962, unchanged by `git range-diff`. My two findings at 21e81d1e8 are repaired in the last one: a folder that a file has to unlock, and copies of the library that shared no bytes.
- **Gate of landing place 2; I read its log.** On 6f6aaa6c3 (tree ca65706cb), 08:50 to 09:49: 30 checks green, none red and none repeated. Among them front-first 972 s, front-suite 1,575 s, cli-suite 2,173 s, script-tests 2,965 s, translate-first 432 s and drt-suite 423 s. lean-build, outcomes, emission and drt-pr were kept from earlier green runs on the same inputs.
- **Not run:** `pnpm check`, which the sentinel runs after the merge (§9.2), and Stryker.

### 2027-01-02T11:09Z · a091-successor-2 (obj-O3) (reviewer) · done → done (942b6799a, repair of the red gate-readers on main)
- **Read:** bd35df04a and 942b6799a. `scenariosLeftOut` no longer judges three files that no scenario reads; their names come from the shared translation of a full check. The second commit has the new row run in the first checks.
- **No scenario reads them, checked in three ways:** none of the 38 files that the 15 scenarios import names one of the three, and there is no `import()` among them; no source of a package names one; and of 1,401 kept records of scenarios from the landing places, the sentinel and one more worktree, none names one. Of 972 records that name no worktree, 10 name file-time.mjs and 9 removed-at-end.mjs.
- **memory-scope.mjs** is in no such record yet. It is in the list for the same reason as the other two, before it turns red.
- **Ran on 942b6799a:** gate-readers and source-rows-guard, 91 passed; the command of the check `source-rows`, 93 passed. On b3dea56d1, the same first commit: `node scripts/check-gate-readers.mjs --any`, exit 0.
- **Not checked:** the red on main's tree without this change, and the red row with run-command.mjs in the list, are the author's. I did not wait for the gate, and `pnpm check` is the sentinel's (§9.2).
- **Open:** the list is needed only while shared looks reach files that did not take the module. When T-P6-885 has repaired that, the list should go, since it would hide a scenario that starts one of these files as a program.
