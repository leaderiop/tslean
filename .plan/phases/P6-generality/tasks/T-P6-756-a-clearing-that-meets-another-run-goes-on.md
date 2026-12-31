---
id: T-P6-756
title: "Clearing what a killed run left ends no run, and takes nothing away that a living one uses"
phase: P6
lane: process
status: in-progress
owner: obj-O7-rev-421
claimed_at: 2026-12-31T01:47Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/declared-inputs.mjs"
  - "tests/declared-inputs.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-756 — A clearing that meets another run goes on

> **Filed 2026-12-31T01:47Z under PROTOCOL §16** (O7) on the coordinator's order, from a red `tests/declared-inputs.test.ts` of landing place 2.

## Goal
What is wrong with a folder that another run left, or is just using, never makes this run red.

## Why
On 2026-12-31 the file was red alone after 132 s: "EACCES, Permission denied: '…/test-record/prove-599175'". `startViews` in `scripts/lib/declared-inputs.mjs` removes the folders `prove-<pid>` of ended processes from the folder of records, which all worktrees share.

## Scope
1. A folder that cannot be removed stays for the next run, and this one goes on.
2. A folder that a living process uses stays, also when the process that made it has ended.

## Acceptance criteria
- [ ] The cause is shown in a folder of its own, or it is said what stays unproven.
- [ ] A row that forces the moment: a folder without rights appears between the two steps of the clearing; the run goes on, and the next one clears it. Red before the change.
- [ ] A row: the maker of a view was killed and its test run still lives; the view stays, and goes when that run has ended. Red before the change.
