---
id: T-P6-850
title: "A run that finds all its tests reused takes no slot"
phase: P6
lane: process
status: in-progress
owner: obj-O3
claimed_at: 2027-01-01T18:07Z
size: M
priority: critical-path
depends_on: [T-P6-849]
human_gate: null
touches:
  - "scripts/heavy.mjs"
  - "scripts/lib/check-slots.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/test-record.mjs"
  - "tests/gate-landed-before.test.ts"
  - "tests/test-reuse-commands.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-850 — A run that finds all its tests reused takes no slot

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, by order of the coordinator.

## Goal

A suite of which every test file has a record that counts ends without waiting for a slot.

## Why

Of the second runs in the 24 hours before 2027-01-01T18:30 in which no file that the suite reads had changed, 46 of front, translate, drt, smt, tsir and features took 5,800 s of clock and 900 s of processor. `scripts/heavy.mjs` asks for a slot before anybody has looked whether something has to run.

This saves clock time, and next to no processor time.

## Plan

1. The records are asked before the slot. When all count, the run ends with their result, takes no slot and counts as light, also for the order of the queue.
2. When something has to run, the run waits as today. Once it has the slot, the keys are made again if anything has changed meanwhile; otherwise the first look counts.
3. Every rule of the queue for what does run stays as it is.

## Acceptance

- [ ] A row: all reused, every slot taken, and the run ends
- [ ] A row: a file that changes during the wait makes its tests run
- [ ] A row: a run with one file to run waits as today
- [ ] The count of a day, clock and processor apart


## Handoff log
