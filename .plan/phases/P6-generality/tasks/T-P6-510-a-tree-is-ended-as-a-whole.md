---
id: T-P6-510
title: "a process that starts while a run is being ended does not get away"
phase: P6
lane: process
status: done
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
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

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

### 2026-12-28T16:19Z · obj-O2 · after the review of a16a6959638695214, and whose process it is
- **The scope: the entry above was wrong.** The coordinator and the reviewer asked whether the scope that the kernel ends can be one that the run does not own. It could: a process that moved itself into a scope of its own (`enterScope`) and then ended a child it had started before would have ended the scope of the run around it. Now a scope is ended as a whole only when this process, or a process found in the run, made it (the number is in its name), and never when this process is in it. Another unit, as `hc-hold`, never had a name that counts.
- **The end of a parent woke a stopped child** (found by the reviewer: processes left in 9 of 21 runs of dc738bb1b, without a scope). The kernel sends SIGHUP and SIGCONT to a stopped group that loses its last link to its session. Now the deepest are killed first, the groups last, and what is awake at a look is stopped again.
- **At the limit of 5 s** what the last look found was dropped. It is killed now, and `killTree` says on stderr that it gave up waiting.
- **Two more:** a group is signalled only while nobody else has its number, and a number that has gone to another process is no longer waited for.
- **`killTree` takes the machine as its second argument**, so rows on a made-up process table need no real signal. They show: a number that another process has since the first, second or third look is not signalled, nor its group, nor what that process started; what is beside and above the run is not signalled; five cases of a scope; the order of the kills; the limit of 5 s. The reviewer's program is a row too, with five rounds.
- **Limits that stay:** an interrupted run without systemd only signals its group, so there a child with a group of its own lives on (said at `endScope`). Without a scope of the run's own, a process that left group and session and whose parent ended before the first look is not found. Between the comparison of the start and the signal a number could in theory change hands.
- **The planted faults of the entry above ran on this machine, with real processes.** The four parts taken out: looking again, the signals to whole groups, the end of a scope in `killTree`, the end of the scope in `heavy.mjs`. None was a check of whose process it is. The old `killTree` of main ran too, and it has no such check. Nothing had been done beforehand to keep other processes safe: no closed box, only two processes of the test's own beside the run, which lived. By the coordinator's order no part of code that ends processes is taken out on this machine any more, unless the user allows it, and then only in a closed box. So the rows added in this entry were not seen red.
- Run with the unchanged code: `memory-scope`, `step-lanes`, `heavy-queue`, 110 rows, green; the rows of this task three times more.

### 2026-12-28T16:25Z · obj-O2 · after the second reading of a16a6959638695214
- **A process whose parent has ended was woken too** (found by the reviewer: processes left in 13 of 15 rounds of 7ca791405, without a scope), since the leader of its group was killed before it. The order is a function now, `killOrder`: a process before its parent, and one that does not tie its group to the session before those that do. Five rows on a table, and the reviewer's program with five rounds.
- **Limit:** a group that is tied only by something that one of its own members started through another group has no right order. `killOrder` ends there and names every process once.
- **A row could be green without `killTree`:** in one run the starters reached the 1 GiB of their scope and the kernel ended it. They have 4 GiB now and start half as many, and the row asks that the scope ended with `success`.
- Run with the unchanged code: `memory-scope` and `step-lanes`, 73 rows, green, under a load of about 80. The last row of `killOrder` came after that and was run with the others of its table.

### 2026-12-29T03:18Z · obj-O1-rev-262 · claimed → done
- **Approved:** f52097d43, on 164f5b030. All of the change was read; what the earlier readings found is repaired (the two entries above). After the move onto T-P6-479 `git range-diff` shows a change in the imports only.
- **Run on f52097d43, unchanged code, by a6787355dd8cca3ec:** `memory-scope`, `step-lanes`, `heavy-queue` and `test-record`, 297 of 297 tests, exit 0, two workers, under a load of up to about 74. I did not run them again.
- **Not shown:** no fault was planted in the code that ends processes after the second entry, by the coordinator's order. So the rows on the made-up process table, on whose process it is and on the order of the kills, were never seen red. They were judged by reading.
- **Limits that stay** are those of the entries above: a run without systemd, and a number that changes hands between the comparison and the signal.
