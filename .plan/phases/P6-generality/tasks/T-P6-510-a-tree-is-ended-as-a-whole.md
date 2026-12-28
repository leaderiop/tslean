---
id: T-P6-510
title: "a process that starts while a run is being ended does not get away"
phase: P6
lane: process
status: claimed
owner: obj-O2
claimed_at: 2026-12-28T16:01Z
size: S
priority: normal
depends_on: [T-P6-479]
human_gate: null
touches:
  - "scripts/lib/memory-scope.mjs"
  - "scripts/lib/test-record.mjs"
  - "scripts/heavy.mjs"
  - "tests/memory-scope.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-510 — A run is ended as a whole

> **Filed 2026-12-28T13:13Z under PROTOCOL §16** by obj-O3-375 on the coordinator's order, from the review of T-P6-479 by a091-successor.

## Goal
When a run is ended, nothing that it started lives on, also not a process that starts at that very moment; and no process of somebody else is ended.

## Why
`killTree` (`scripts/lib/memory-scope.mjs`) reads the tree once through `/proc` and then sends SIGKILL to each number it found. What a process starts after it was read is not on the list, and has no parent in the tree afterwards. A number can also be free, and used again, between the reading and the signal. `scripts/heavy.mjs` and the runs alone of T-P6-479 use it. Under the tracer the kernel ends what is traced (`PTRACE_O_EXITKILL`); runs without it are those declared with `reads`, `prove`, and the single runs after a daily check.

## Instructions
1. Look first at a group that the kernel ends as a whole: the scope of systemd that `scoped` makes already (`cgroup.kill`), for a run that has one.
2. Where there is no such group: SIGSTOP to what was found, read again until nothing new appears, then SIGKILL to all.
3. Never signal a number that is not known to be ours and still running.

## Acceptance criteria
- [x] A row with a command that starts processes without end: after the kill none is left; the row is red with the present `killTree`
- [x] The same without systemd
- [x] A row shows that a process outside the run is not signalled
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T16:10Z · obj-O2 · for review
- **`killTree`** stops what it finds, looks again until nothing new is there and no thread can start anything, and only then kills. It looks at parent, group and session, so it also finds a process whose parent has ended. Groups are signalled as a whole. What sits in a scope `tsl-run-…` or `tsl-check-…` that does not hold this process is ended by the kernel (`cgroup.kill`). It blocks until all signals are sent, at most 5 s, since T-P6-479 calls it in an `abort()` that is followed by the exit.
- **`heavy.mjs`**: a run in a scope that is interrupted ends what is left in the scope. Before, a child with a session of its own lived on.
- **Rows** in `tests/memory-scope.test.ts`: a starter whose processes have sessions of their own, and a chain where each starts the next and ends, each in a scope and without systemd, with two processes beside the run that must live; a process that only the scope still holds; an interrupted run.
- **Planted faults**, each red: the old `killTree` (both rows with sessions, and the scope row; the chain was no fault of the old one), one look instead of several, no signals to groups, no `cgroup.kill`, no end of the scope in `heavy.mjs`. Ten repeats of the rows under a load above 50: green.
- **Limits:** without a scope, a process that left group and session and whose parent ended before the first look is not found, and an interrupted run without systemd still only signals its group. Before each signal the start of the process is compared; between the comparison and the signal its number could in theory be free and used again, since Node has no pidfd. No row shows that comparison.
- Not needed: `scripts/lib/test-record.mjs`. The runs alone of T-P6-479 call `killTree` as it is.
- **Not part of this:** the two DRT rows of the red check of c7b8a4ebf (`endless-cases`, `starved-worker`). See the message to the coordinator: no process was left behind there.
