---
id: T-P6-377
title: "Trial of Turborepo with a stop rule"
phase: P6
lane: process
status: dropped
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-364, T-P6-365, T-P6-366, T-P6-367, T-P6-368, T-P6-369, T-P6-374]
human_gate: null
touches:
  - ".plan/reports/P6-build-tool-trial.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-377 — Trial of Turborepo with a stop rule

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
A measured yes or no, on a branch that is not merged by this task.

## Why
Turborepo shares its local cache between worktrees without setup. On the code of 2026-12-26 a tool that decides per package would still run 99 % of the test time, so the trial comes after the split.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. Set it up on a branch: tasks for types, tests and the check steps, with their inputs.
2. Replay the last 100 merges with it, and with our own results per file. Try Nx only if Turborepo fails for a reason Nx does not share.
3. Stop rule: it must skip at least 40 % of the test time, never skip a test that would have failed, and slow a change that affects everything by no more than 5 %. It must also save more than our own results per file, or it is one more thing to maintain. Judge it by the table in the log of T-P6-373 (dropped): a tool that reruns whole package suites asks for 95 to 99 % of the test time, and results per file for 57 % (70 % when `src` changes).

## Acceptance criteria
- [ ] The report has the numbers of the stop rule and the decision
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T21:43Z · obj-O3-375 · todo → dropped
- Decided by the coordinator on this calculation. Nothing was installed and the task was never claimed.
- The last 100 landings on main with a change of code, replayed against the records of 830 test files (T-P6-375; 16,177 s of test time):

  | Rule | Test time a landing asks for, mean | median | saved, mean |
  |---|---|---|---|
  | Turborepo, with the inputs that the tests really read | 92 % | 100 % | 8 % |
  | Turborepo, only the declared dependencies between packages | 79 % | 100 % | 21 % |
  | our results per test file | 71 % | 97 % | 29 % |

- The stop rule asks for 40 % saved, no wrong skip, and more than our own results per file. The first row saves 8 %. The second stays below 40 % too and skips wrongly: in 33 of the 100 landings it leaves out test files that read a changed file, 1,455 times in all. The tests of every package read files of other packages.
- Nx would decide by the same packages, so it was not looked at.
- Limits: a calculation, not a run of the tool, so the time of a change that affects everything was not measured. A landing is all commits with one task number. The records are of different days; about 230 of today's 1,064 test files have none. A file that was split since is not matched to its parts. New files in a folder that a test lists are not counted.

### 2026-12-28T21:48Z · obj-O3-375 · correction
- The third row of the table is wrong: our results per test file ask for 48 % of the test time in the mean and 39 % in the median, so they save 52 %, not 29 %. The first calculation counted each change of `vitest.config.ts` as a change for every test. The real key leaves out the lines that name another test file, and nearly all changes of that file are such lines. This row was counted again with the rules of the key and the records of 974 test files (18,223 s).
- The two rows about Turborepo stay as they are: it takes a file as a whole. The decision stays too: the distance to our own results is larger than the table says.
