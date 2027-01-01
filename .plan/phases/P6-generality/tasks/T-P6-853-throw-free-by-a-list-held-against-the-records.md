---
id: T-P6-853
title: "The gate would keep throw-free by a list of what it reads, and says for a day whether that would have been right"
phase: P6
lane: process
status: in-progress
owner: obj-O3
claimed_at: 2027-01-01T18:17Z
size: M
priority: critical-path
depends_on: [T-P6-850]
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "scripts/check-gate-readers.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/gate-words.mjs"
  - "tests/gate.test.ts"
  - "tests/gate-readers.test.ts"
  - "tests/support/gate-world.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-853 — The gate would keep throw-free by a list of what it reads, and says for a day whether that would have been right

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, by order of the coordinator.

## Goal

A count that says whether `throw-free` may keep its green result when no file changed that it reads. Nothing is kept yet.

## Why

`throw-free` runs again for every changed file outside the plan. In the 24 hours before 2027-01-01T18:30, 12 of its 20 second runs followed changes that no record of its tests has read: 2,600 s of clock and 6,800 s of processor. Over five days no such second run was red.

This would save processor time and clock time.

## Plan

1. A list by hand in the gate table says what the six test files read, as whole folders.
2. `check-gate-readers` holds that list against the records of the six files: one file that a record has and the list lacks is red, and is named.
3. The gate runs `throw-free` as today. When the list says that nothing changed since the last green run, it writes one line: kept by the list, and green or RED in truth.
4. After a day with such lines: one red among them, and the list does not go in. Else the list decides, in a second commit with its own review.

## Acceptance

- [ ] A row: a file of a record that the list lacks is red, by its name
- [ ] A row: the line is written for a green and for a red run, and only when the list says that nothing changed
- [ ] The check still runs each time
- [ ] The count of a day, clock and processor apart


## Handoff log
