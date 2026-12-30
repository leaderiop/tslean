---
id: T-P6-725
title: "Ten test files leave no record only because they ask git about this repository: a record can hold the question and its answer"
phase: P6
lane: process
status: dropped
owner: null
claimed_at: null
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/test-record-trace.c"
  - "scripts/lib/record-key.mjs"
  - "scripts/check-steps/README.md"
  - "tests/test-record.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-725 — A record holds the answer of git

> **Filed 2026-12-30 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order after the table of the 112 files that main's check ran at 32baee3b6.

## Goal
A test file whose only reason for no key is "asks git about this repository" leaves a record that counts, as long as git still gives the same answers.

## Why
- A process that reads the folders of git ends the record today, whatever it asked (`readLog` in `scripts/lib/test-record.mjs`).
- In main's check of 32baee3b6 ten files ran only for that reason, with these seconds: compare-outputs 89, gates-on-the-repository 18, import-reader 16, check-plan 11, lean-canary 6, mutation-guard-census 6, gate-table 4, qadi-figure-guard 2, mutation-scope and census-generality under 1. In sum about 153 s of test time, on a loaded machine.
- That is the most it can save in one check. Measure first how many of the ten would keep their answer from one commit of main to the next: a question that names HEAD, the log or the state of the worktree changes with nearly every commit.

## Instructions
1. List the exact git questions of the ten files. For each: does its answer stay the same over the last 20 commits of main, and what does asking it again cost? If less than half of the 153 s can be saved, write that here and drop the task.
2. The record holds each question as an input: the arguments, the folder, the variables that git reads, the exit code and a hash of the whole output. When the record is judged, the question is asked again; another answer means the file runs.
3. Fail closed. The record ends as today when the arguments or the output cannot be read whole; when the command is not on a closed list of commands that only read; when a program other than git reads the folders of git; when git starts another program (a hook, a filter, a pager, a remote); or when the answer cannot be repeated cheaply and exactly.
4. A question about files in a temporary repository of the test stays as it is today.
5. Not part of this task: files that look at processes, load, disk or connections. They run every time; what they test is the machine (coordinator, 2026-12-30).

## Acceptance criteria
- [ ] The table of instruction 1, and the decision that follows from it
- [ ] Rows: the same answer reuses the record; another output, another exit code, a command outside the list, cut output and a git that starts another program each end or refuse it
- [ ] One full check of main after the landing: which of the ten files were reused, and the seconds

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

**2026-12-30, a091-successor-2: amended on the coordinator's order.** T-P6-702 is dropped and no longer a dependency. Its priority is low; the plan has no such value, so the field stays `normal`: take it after everything else of O3. First only instruction 1 (how much of the 153 s is real), after the measurement of T-P6-713.

**2026-12-30, a091-successor-2:** T-P6-712 is dropped and no longer a dependency.

**2026-12-30, a091-successor-2: todo → dropped by its own rule (instruction 1). At most 49 s of the 153 s can be saved in a check of main on average, 32 %; the limit was half.**
- **How it was looked at:** no new run. The list of each file's latest record says which files and folders of the repository it reads. For the last 20 full checks of main: were these all as in an earlier green check of the three days before? The answers of git were left out, and all else that a record holds, so the number is the most there can be. Today's lists were used for the older commits too.
- **Per check:** 109 s in 9 of the 20, under 1 s in the other 11.

| File | Asks git | Could have been reused, of 20 |
|---|---|---|
| compare-outputs | `ls-files`, the JSON files of the fixtures | 9 |
| import-reader | `ls-files`, all code | 9 |
| gate-table | `ls-files`, `grep` | 9 |
| mutation-scope | `ls-files packages/front/src` | 11 |
| census-generality | `show`, one file of a fixed commit | 10 |
| gates-on-the-repository | `ls-files packages`, and what the gates it starts ask | 0: reads the folder of the task files |
| check-plan | not found by reading the test | 0: reads every task file |
| lean-canary | `grep`, one task id | 0: reads every task file |
| qadi-figure-guard | `ls-files`, the documents | 0: reads the tracker |
| mutation-guard-census | `rev-parse HEAD` | 0: another answer for each commit |

- **For whoever changes `scripts/lib/test-record.mjs` next** (it ends the kept records anyway): take along the reason without a key that names the old compiled file, "… not made from the sources (Say)". It is left over from T-P6-713, written and tested on `tsl/T-P6-712-land` (`oldBuild`, about 15 lines).
