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
- [ ] A row with a command that starts processes without end: after the kill none is left; the row is red with the present `killTree`
- [ ] The same without systemd
- [ ] A row shows that a process outside the run is not signalled
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
