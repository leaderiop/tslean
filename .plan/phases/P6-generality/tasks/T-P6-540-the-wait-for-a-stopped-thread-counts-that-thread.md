---
id: T-P6-540
title: "The wait for a stopped thread counts the processor time of that thread, not of the whole process"
phase: P6
lane: drt
status: done
owner: obj-O2
claimed_at: 2026-12-28T18:14Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/drt/src/left-threads.ts"
  - "packages/drt/test/left-threads.test.ts"
  - "packages/cli/test/drt.test.ts"
  - "packages/drt/src/tsrunner.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/changes/CCR-EL-540.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-540 — The wait for a stopped thread counts that thread

> **Filed 2026-12-28T18:14Z under PROTOCOL §16** by obj-O2, on the coordinator's order, a slice of O3, after T-P6-292.

## Goal
`drt` and `analyze` give up the wait for a stopped worker only when that worker is seen to go on, whatever else the process does.

## Why
- `leftEnded` gives up when the process has used 1000 ms of processor time since the wait began. That is the time of all its threads. Beside others that work (of the solver, of the compiler and the memory of Node, or a second worker that does not stop) a healthy worker that the machine has not run yet is given up too.
- Measured with a healthy worker whose stop takes effect after 3 s: alone, the wait lasts 3003 ms and it has ended; beside one busy thread, the wait ends after 1009 ms and it has not.
- The result: `leave` ends the process in place of the threads. With `process.execve` the exit code is still right. Without it (Windows, Node before 22.15) a good run ends by SIGKILL.
- The row "drt gives its exit code when each thread that it stopped has ended" was red in the full check of 7dba3c899. That this is its cause is probable, not proved: its message was not there yet.

## Instructions
1. Judge by the time of the worker itself. First try whether `Worker.cpuUsage()` answers for a thread in the loop over `JSON.parse` that V8 does not stop; no answer says nothing about the thread. Where the time of the worker cannot be had, look for a measure that errs towards waiting, with the bound of 60 s.
2. A thread that goes on for good is still given up after about 1 s of its own time where that can be read.
3. Rows that make the moment certain: a healthy worker whose stop takes effect late, beside a busy thread of the process; and one that does not stop, beside the same.

## Acceptance criteria
- [x] The first row is red on the code before
- [x] The rows of T-P6-292 expect what they expected
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T18:24Z · obj-O2 · claimed → review
- Did: branch `tsl/T-P6-540-own-time`, c3be54511, on main d1dc0b3f6. `leftEnded` reads the processor time of each stopped worker: on Linux from `/proc/self/task/<thread>/stat` (the worker writes its thread number into the shared ledger before the module is loaded), else from `Worker.cpuUsage()`, else of the process with a limit of 10 s in place of 1.
- Acceptance: left-threads 24 passed; tsrunner, starved-worker, worker-isolation, clock-reads, helper-ends → 231 passed; the rows of T-P6-292 in packages/cli/test/drt.test.ts → 9 passed; tsc 0
- Tree: 90916fcdcb3e539f07c06af8a9c609c81d458960
- Baseline-only: no
- Probes: the new row (a healthy worker whose stop comes 2.5 s late, beside a busy thread, without `process.execve`) on the code before: the process ended by SIGKILL in place of exit 0. By hand: a `JSON.parse` loop whose thread number is not known does not answer `cpuUsage()` and is given up after 10 s of the process (33 s on the wall at low weight and a loaded machine)
- Regenerated artifacts: none run
- Flakes: none
- Evidence: the commit above; full check deferred (§9.2)
- Deviations: none
- Open: where there is no `/proc`, a `JSON.parse` loop now costs up to 10 s of processor time at the end of a run, before 1 s. The other row with a busy thread, for a worker that does go on, was green before as well: it only holds that such a worker is still given up
- Next: the cause of the red row in the full check of 7dba3c899 is confirmed when its message shows `[0, false]`

### 2026-12-28T18:29Z · a091-successor · review → done
- Verdict: APPROVED, code 685705f99 (c3be54511 rebased onto a996c8dcd, where only the plan had changed; range-diff: equal). It holds for a rebase with the same content.
- By reading: the thread number is written before the module is loaded, and `stop` reads it from the ledger of the worker that it stops. When the thread is gone and its `exit` has not come yet, the reading is null and the limit of the process counts, which errs towards waiting. A `cpuUsage()` that rejects leaves the reading null too. The text of the spec says what the code does.
- Accepted, only without `/proc`: a worker that answered `cpuUsage()` once and then never again keeps its last reading, so the wait for it ends after the 60 s and not after the 10 s of the process. Such a worker answered after it was told to stop, so it is not expected to go on.
- Run by me, at low weight, on c3be54511: tsc 0; `left-threads`, `tsrunner` and `worker-isolation`, 223 of 223; the rows of T-P6-292 in packages/cli/test/drt.test.ts, 9 of 9.
- **Not run by me**: `starved-worker`, `clock-reads`, `helper-ends`, and the new row on the code before; those are the author's. No system without `/proc` was tried by either of us.
- Open: the cause of the red row in the full check of 7dba3c899 is still only probable; `pnpm check`, deferred to the sentinel (PROTOCOL §9.2).

### 2026-12-28T21:17Z · obj-O7 · landed, and the wide run
- Landed with gate 2 as 4c72a0998. drt-suite and cli-suite of that gate are green. `features`, which the gate leaves to the sentinel, was run by hand on the same code: 231 of 231 in 15 files. That is the wide run on which the approval rested.
- Still open, as obj-O2 reported it: the cause of the red row of 7dba3c899 was never confirmed.

### 2026-12-28T21:21Z · obj-O2 · done, what is left open
- **The red row of 7dba3c899**: its cause was not confirmed. That check was stopped and left no text of the assertion. The fault that this task repairs was shown apart from it, by the new row.
- **The case that remains**: a healthy thread is still given up when the machine does not run it at all while the rest of the process uses 10 s. It needs a Node older than 22.15 or Windows, and it ends in a loud failure, never in a pass. A minute at the end of every such run would be the worse trade.
- **Without `/proc`**: a worker that answers `cpuUsage()` once and never again is waited for up to 60 s. Nobody has tried macOS or Windows.
- `docs/cli.md` gets the remaining case for the users with T-P6-559, which changes the same code next.
