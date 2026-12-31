---
id: T-P6-765
title: "A test file that was red alone and green in vitest keeps its real time, so the longest files go first"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-31T04:43Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/test-reuse.mjs"
  - "tests/test-reuse.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-765 — A test file that was red alone and green in vitest keeps its real time, so the longest files go first

> **Filed 2026-12-31 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order.

## Goal
The files that run alone go longest first, also one whose last run alone was red.

## Why
A file that was red alone and then green in vitest is recorded with 0 ms (`settle` in `scripts/lib/test-reuse.mjs`), so it goes last the next time. `analyze-lean-replay` ran by itself at the end of `cli-suite` in both gates of 2026-12-31, 05:13 CET, for 199 and 195 s. Computed from the logs, the longest first gives 1,878 s for 2,069, 881 s for 1,045, and nothing in the third gate looked at (04:35), where no such file ran last.

## Looked at and not done: 24 GiB for the cli suite
From the logs of the same three gates, no new runs: memory holds the number of files at once down for 78 to 91 % of the computed time, the eight places for 4 to 8 %. With a limit of 24 GiB for 16 the computed time falls by 27 to 34 %. The coordinator's rule for a larger share: at least 16 GiB left after the 24 and all reservations, and under 2 % of the last minute lost to waits for memory. By the lines of the 15 starts of this suite in a landing that are kept (2026-12-30 23:34 to 12-31 05:42), at most 4 would have got it: 15 had 40 GiB available, 4 were under 2 %. What was reserved is not in those lines, so 4 is an upper bound. The coordinator asked for half, so the limit stays at 16 GiB.

The peaks hold no page cache: `memoryOfTree` adds `RssAnon`, `RssShmem` and `VmSwap`. The 6.8 GiB of `verdict` are memory of its processes (its last twelve peaks: 6,727 to 6,941 MiB).

## Plan
The record gets the time that the run alone took.

## Acceptance
- [ ] A row: a file that was red alone and green in vitest starts by its real time the next time, before a shorter one; red without the change
- [ ] `pnpm check` exits 0

## Handoff log

