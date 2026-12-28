---
id: T-P6-540
title: "The wait for a stopped thread counts the processor time of that thread, not of the whole process"
phase: P6
lane: drt
status: claimed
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
- [ ] The first row is red on the code before
- [ ] The rows of T-P6-292 expect what they expected
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
