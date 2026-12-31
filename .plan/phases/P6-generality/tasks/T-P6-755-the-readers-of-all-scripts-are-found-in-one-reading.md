---
id: T-P6-755
title: "The tests that name or reach a script are found in one reading of the code, also when somebody asks about every script"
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
  - "scripts/lib/gate-rules.mjs"
  - "scripts/affected-tests.mjs"
  - "tests/affected-tests.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-755 — One reading for all scripts

> **Filed 2026-12-31T01:47Z under PROTOCOL §16** (O7) on the coordinator's order, from a red `source-rows` of landing place 2.

## Goal
`readersOf` for every script costs little more than for one.

## Why
The row "each script has a test that names or reaches it" (T-P6-566) went over its 120 s in the night of 2026-12-31 and ended five suites with it. Place 2 measured about 10.4 s of processor time for it, and 104 s by the clock at a load of 108 to 110. `testsThatName` read every script and every test again for each question, two questions for each script.

## Scope
1. What is read, and which file holds a name, is found once and handed to each question. The limit of the row stays.
2. Nothing is kept for a caller that did not ask for it: the files can change between two questions.

## Acceptance criteria
- [x] The answers for all scripts and helpers are the same before and after.
- [x] Named: what the time by the clock was spent on; processor seconds and seconds by the clock of the row, before and after.
- [x] Named: how much faster `affected-tests` answers.

## Handoff log

### 2026-12-31T01:51Z · obj-O7-rev-421 · in-progress → review
- **What it did again:** `testsThatName` read each script, each helper and all test files anew, took their comments out and looked for every name in every text, twice for each script asked. `namesInCode` does that once, and each name is looked for once. Who asks about several files hands it over: `answer` of `affected-tests.mjs`, and the row. Without it a question reads the files as before, so no answer is older than its question.
- **The same answers:** `readersOf` for all 304 scripts, helpers and one fixture, and `testsNaming` for three groups, byte for byte the same on db1f965c1 and on a6ad6060f.
- **What it waited for:** a processor. In a run of the old code over all files the process had no child and was always ready to run; in 11 s it was on a processor for 7 and waited for one for 3. In its first minutes it also waited for the files, which were not in memory yet; how long is not measured. No git and no other program is started. So fewer processor seconds and fewer reads are the repair, and the clock follows.

| | Before | After |
|---|---|---|
| The row, by place 2 at load 108 to 110 | 10.4 s processor, 104 s clock | not measured there |
| The row, here, one after the other at load 60 to 90 | 8.2 s clock | 1.8 s clock |
| Its whole test file, there too | 11.5 s processor, 16.4 s clock | 6.2 s processor, 13.4 s clock |
| `readersOf` for all 304 files | 65.3 s processor | 1.7 s processor |
| `affected-tests` for 40 scripts | 7.3 s processor | 0.5 s processor |
| `affected-tests` for one script | 0.18 s processor | 0.13 s processor |

- **Limit:** the row keeps its 120 s.
- **Run on a6ad6060f, green:** `affected-tests` (8 rows) and `gate-table` (57), the types of the tests, static-steps, source-rows, source-readers. **Not run by me:** the other tests that name `gate-rules.mjs`, check-gate-readers, and the whole suites: left to the gate.

### 2026-12-31T01:58Z · obj-O1-rev-430 · review → done (head 2f18b7e18)
- **Did:** read the whole change and compared the old and the new answers with a program of my own. No reader is missed and none is added. Approved.
- **Acceptance:** all three criteria hold; the seconds are the author's measurements. Whole suites: in the gate.
- **Tree:** 2f18b7e18 on db1f965c1, detached in a worktree of mine; the code is that of a6ad6060f.
- **Probes:** the scripts of db1f965c1 and those of this head, both on the files of this head. `readersOf` for 440 files (every tracked file of `scripts/`, `tests/` and the packages' `test/support/`, the folders of `tests/fixtures/`, two names that do not exist): 9905 readers, `near` and `far` the same for each. `testsThatName` for 60 mixed groups of one to six files, about two thirds of them with a filter `through`, with the reading handed over and without: the same. `answer` for 15 of these groups: the same. By reading: the row may drop its filter by name, since a file's own name is always among those looked for.
- **Commands:** the 11 test files that name `gate-rules.mjs` or `affected-tests.mjs`: 380 of 381 rows green, one red (below). `static-steps`: passed. `check-gate-readers --any --since 0`: ok.
- **By the author, not repeated by me:** the measurements of time.
- **Not run by me:** the whole suites.
- **Limits:** who hands a reading over gets answers as old as that reading. Both callers make it and use it at once.
- **Recordings, regenerated artifacts, flakes, baseline-only:** one flake, not of this task: `tests/gate-together-made.test.ts`, "nothing moves: it ran once, in the gate and not before it, and they land", was red once in the run of the 11 files and green three times alone. Its line 118 wants "start late" after "start slow-quick", but both steps begin with the gate as processes of their own, so nothing fixes their order. The line is the same on main. No recording and no generated file changes.
- **Valid for:** a6ad6060f and each rebase whose range-diff shows only "=".
