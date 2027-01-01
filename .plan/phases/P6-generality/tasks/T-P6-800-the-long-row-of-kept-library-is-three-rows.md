---
id: T-P6-800
title: "The long row of kept-library is three rows with one shared build"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2027-01-01T02:24Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/kept-library.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-800 — The long row of kept-library is three rows with one shared build

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, on the order of the coordinator.

## Goal

No row of this file comes near its limit of 600 s in a gate.

## Why

One row does three things one after the other: another project changes a compiled file of the library behind a wall, in a run that trusts it, and in such a run that is killed. Place 2 counted eight rounds since 2026-12-31 11:00 in which that row ran into its 600 s. Each time the whole file ran once more at the end of the cli suite.

## Plan

1. One row for each of the three ways. The changed file of the library is built once.
2. Each row has its own copy of the library and its own copy of the changed file.
3. No case is dropped and no limit is raised.

## Acceptance

- [ ] Every assertion of the old row is in the new rows, and each row passes when it runs alone
- [ ] A row that damages its copy changes nothing for the next one
- [ ] The time of each row before and after, alone and in a gate

## Handoff log
