---
id: T-P6-756
title: "Clearing what a killed run left ends no run, and takes nothing away that a living one uses"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-31T01:47Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/declared-inputs.mjs"
  - "tests/declared-inputs.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-756 — A clearing that meets another run goes on

> **Filed 2026-12-31T01:47Z under PROTOCOL §16** (O7) on the coordinator's order, from a red `tests/declared-inputs.test.ts` of landing place 2.

## Goal
What is wrong with a folder that another run left, or is just using, never makes this run red.

## Why
On 2026-12-31 the file was red alone after 132 s: "EACCES, Permission denied: '…/test-record/prove-599175'". `startViews` in `scripts/lib/declared-inputs.mjs` removes the folders `prove-<pid>` of ended processes from the folder of records, which all worktrees share.

## Scope
1. A folder that cannot be removed stays for the next run, and this one goes on.
2. A folder that a living process uses stays, also when the process that made it has ended.

## Acceptance criteria
- [x] The cause is shown in a folder of its own, or it is said what stays unproven.
- [x] A row that forces the moment: a folder without rights appears between the two steps of the clearing; the run goes on, and the next one clears it. Red before the change.
- [x] A row: the maker of a view was killed and its test run still lives; the view stays, and goes when that run has ended. Red before the change.

## Handoff log

### 2026-12-31T02:14Z · obj-O7-rev-421 · in-progress → review
- **The cause, shown in a folder of its own:** the clearing gives rights with `chmod -R` and then removes. When a view starts between the two, the kernel makes `work/work` in it, a folder without rights, and the removal ends with exactly the message of place 2. The two old steps against views that start at that moment: 7 of 150 rounds ended so; in the others they removed the view of a living run. **Not proven:** that `prove-599175` went this way; the folder is gone.
- **Repair:** a folder that cannot be removed stays, and the next run clears it. Before it clears, a run asks whether a living process uses the folder (`inUse`): its path stands in the command of `bwrap`, and then among the mounts of all that run in the view, as each view lays its folder `used` over itself for that. The kernel does not name the folders of an overlay there.
- **The rows:** one lets a folder without rights appear between the two steps, by a `chmod` of its own on the PATH; one kills the maker of a view whose run still lives. Both are red on the old code (EACCES; the view is gone) and green on the new one, three times each. They touch the folder of records of the test alone, and end only the group that they started.
- **Limits:** a run in a box with processes of its own does not see the others. If it shared the folder of records, it could still take a living view away. In the repository only the box of Lean (`wall.ts`) and small programs in the tests run in such a box, and none of them clears records, by reading. The end of a run also leaves its own view behind when it cannot remove it, and says nothing.

Can a run that loses its view leave a record that counts? Only when the maker of the view lives, and the old clearing took no folder of a living maker: it asks for `/proc/<pid>`, and only that process writes the record. So no kept record is dropped. Shown by a trial in a small repository with its own records, the view removed by force under a living maker: a test that reads a file outside its list and is green without it too gets a key when the view goes in the first run or in both (the real file shows through), and none otherwise; one that holds the content gets none. A second process with the old clearing left the view of a living maker. Not excluded: a pid given out again between the look and the removal.

`verify` without r.json at 02:10:07 (proven-needs-every-step, row 1) was not this clearing: the file is traced and has no view, and its folder has another name. Its cause is not known.

- **Checks:** tests/declared-inputs.test.ts (32) and tests/test-reuse.test.ts (108) green in both views, types, static-steps and source-readers, all on f22709f19; the head after it differs only by the review of T-P6-755 in its task file.
- tests/shadow-extractions, tests-of-packages and vitest-projects, which name the script too, are green on the rebased head bf7120f2f.
- **Follows in a task of its own, by order of the coordinator:** no key when a view is gone or was exchanged at the end of a run.

### 2026-12-31T02:22Z · obj-O1-rev-430 · review → done (head c5298673d)
- **Did:** read the whole change and tried views of killed makers with a program of my own. Approved.
- **Acceptance:** all three criteria hold. Whole suites: in the gate.
- **Tree:** c5298673d on 323177ae3, detached in a worktree of mine; the code is that of bf7120f2f.
- **Probes:** in a folder of my own, never in the shared one. The maker of a view was killed and its run lived on: as a plain program, with a cleaned environment and another working folder, in a box with processes of its own inside the view, and with the folder of records given by a link. Each time the view stayed while the run lived, and the next clearing took it when the run had ended. By reading: the command of `bwrap` is looked at before the mounts, so a program that changes from the one to the other in between is seen by its mounts.
- **Commands:** `tests/declared-inputs.test.ts`: 32 of 32. `static-steps`: passed. `check-gate-readers --any --since 0`: ok.
- **By the author, not repeated by me:** `tests/test-reuse.test.ts` and the three other files that name the script; that both rows are red on the old code; the trial about records without their view.
- **Not run by me:** the whole suites.
- **Limits:** those of the author, and two small ones. A run that gets the very number of a dead one whose folder could not be removed ends at `mkdirSync(place)`; main has that too, and it belongs in the task that follows. A clearing that itself runs inside a view does not see that this view is in use; no test clears the shared folder from inside one, by reading.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none. The keys of the declared test files change, as this script is a part of them.
- **Valid for:** bf7120f2f and each rebase whose range-diff shows only "=".
