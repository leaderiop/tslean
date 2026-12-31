---
id: T-P6-707
title: "A run leaves no folder in /tmp, also when it is killed, and the gate says early what fills it"
phase: P6
lane: process
status: claimed
owner: obj-O7
claimed_at: 2026-12-31T01:19Z
size: M
priority: normal
depends_on: ["T-P6-703", "T-P6-706"]
human_gate: null
touches:
  - "scripts/lib/stand-back.mjs"
  - "scripts/lib/temporary-room.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/gate.mjs"
  - "scripts/check-steps/README.md"
  - "tests/temporary-room.test.ts"
  - "tests/support/gate-world.ts"
  - "packages/cli/test/lean-wall.test.ts"
  - "tests/memory-scope.test.ts"
  - "tests/test-reuse.test.ts"
  - "tests/test-reuse-during.test.ts"
  - "tests/support/askable.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-707 — A run leaves no folder in /tmp

> **Filed 2026-12-30T15:01Z under PROTOCOL §16** (O7, O5) on the coordinator's order. After T-P6-706, not critical.

## Goal
Nothing of a run of ours is in /tmp when it has ended, however it ended. Who starts a gate learns early that /tmp fills up, and what fills it.

## Why
/tmp holds 1,048,576 file entries, whatever space is free. On 2026-12-30 at 16:00 local time 5.5 % were left, and below 5 % every gate refuses to start (T-P6-482). It says nothing before. The coordinator then removed old copies and three `tsl-walled-*` folders of 28 December (18,400 entries and 2.9 GiB of memory each): 21 % free.

Read after that, at about 16:25: 531 folders named `tsl-*` were left, 27 older than three days, 328 between one and three days, 10 younger than an hour. The command, the folder, the variables and the open files of all processes that we may read name none of them. So none was seen to be live, which is no proof for a run that began later. The most entries: `tsl-kept-root` (3 folders, 6,010), `tsl-step-record` (3, 2,446), `tsl-predicates` (32, 1,727), `tsl-no-part` (45, 1,307).

## What applies
- About 526 lines of the code call `mkdtemp`. Repairing each is not the way, and a killed run repairs nothing.
- A test file that runs alone for its record has one folder for all, `tsl-measure-<pid>-…` in the worktree, and T-P6-703 removes those whose process is gone (`pruneOldRuns`). A plain `vitest run` has none: its tests write to /tmp.
- Some programs write to /tmp whatever `TMPDIR` says, and some tests need a short path or a folder outside the worktree (`tsl-walled-*`). Look why before moving one.
- A number of a process is given again. A folder is old only when the start time of the process does not match either.

## Scope
1. A plain run of vitest gets one folder of its own for temporary files, named by its process and the start of it, and removes it at its end.
2. The next run removes the folders of runs whose process is gone, this kind, `tsl-walled-*` and `tsl-measure-*` alike, by one rule. It removes nothing without such a name, and nothing of another user.
3. Below 15 % free entries or space the gate says so in one line, with the folders that hold the most, and goes on. The refusal at 5 % stays.
4. The folders that lie there now have no process in their name. Whoever builds this looks again which are live, and removes those older than a day once, after asking the coordinator.

## Acceptance criteria
- [ ] A row for a run that ends well, one that is red and one that is killed: nothing is left after the next run.
- [ ] A row: the folder of a live process stays, and one whose process number now belongs to another process goes.
- [ ] A row for 15 % and for 5 %, with made-up numbers.
- [ ] No test result loses its record by the new folder.
