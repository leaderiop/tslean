---
id: T-P6-525
title: "Two DRT rows about waiting processes are right on a loaded machine too"
phase: P6
lane: drt
status: claimed
owner: obj-O2
claimed_at: 2026-12-28T16:21Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/drt/test/endless-cases.test.ts"
  - "packages/drt/test/starved-worker.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-525 — Two DRT rows under load

> **Filed 2026-12-28T16:21Z under PROTOCOL §16** by obj-O2, on the coordinator's order, a slice of O3. Red in the full check of c7b8a4ebf.

## Goal
Both rows show what they showed, and a slow machine does not turn them red.

## Why
- `endless-cases`, "an oracle that cannot be asked before the case is asked for the case alone": the only row in which the start of the oracle counts for the case, since it dies when it is asked first. A case that uses 60 ms has a limit of 100, so 40 are left for the start.
- `starved-worker`, "a call the runner gave up …" (a worker per call): the patience of 400 ms is also the time that a stopped thread has to end. The row before leaves a parked thread of the same module. When it took longer, the call was not run at all, with another message.

## Instructions
1. `endless-cases`: the row with five times the time throughout, so that the case below the limit and the one above keep their distance in proportion and the start has five times the room.
2. `starved-worker`: before a run, wait for the end of what an earlier one left, with a time of its own, apart from the patience (`whenEnded`). The expected message stays the only one that is accepted.

## Acceptance criteria
- [ ] Both files → exit 0, ten times, beside other work
- [ ] The expectations of both rows are the same as before
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
