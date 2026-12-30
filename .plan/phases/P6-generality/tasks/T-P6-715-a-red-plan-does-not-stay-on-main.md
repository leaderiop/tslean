---
id: T-P6-715
title: "Commits made under the lock that make the plan red do not stay on main"
phase: P6
lane: process
status: in-progress
owner: obj-O7-rev-421
claimed_at: 2026-12-30T16:17Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/main-lock.mjs"
  - "scripts/with-main-lock.mjs"
  - "tests/with-main-lock.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-715 — A red plan does not stay on main

> **Filed 2026-12-30T16:17Z under PROTOCOL §16** (O7) on the coordinator's order.

## Goal
`node scripts/with-main-lock.mjs` leaves main as it was when the command made the plan red.

## Why
On 2026-12-30 a task file with a priority that the plan does not know came to main (c31a9d18c). The script saw it and said so (T-P6-453), but the commit stayed, and the watch of main stopped at it.

## Scope
1. When the plan is red after the command, main goes back to where it was, before the lock is released. The commits stay under a name that is printed, so nothing is lost.
2. A plan that was red before may be repaired in steps: commits stay when they bring no error that was not there.
3. What cannot be taken back safely stays and is said: another branch in the primary checkout, a main that does not come after the old one, local changes to the same files.

## Acceptance criteria
- [ ] A row for each point of the scope, and one that untracked files and changes in other files of the primary checkout are untouched.
- [ ] No file of the record keys is changed.
