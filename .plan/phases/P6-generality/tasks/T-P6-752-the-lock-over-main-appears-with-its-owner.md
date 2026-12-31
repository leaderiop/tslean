---
id: T-P6-752
title: "A holder of the lock over main that is killed at any moment leaves a lock that the next one can take over"
phase: P6
lane: process
status: claimed
owner: obj-O7
claimed_at: 2026-12-31T00:25Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/main-lock.mjs"
  - "scripts/with-main-lock.mjs"
  - "tests/with-main-lock.test.ts"
  - "tests/check-slots.test.ts"
  - "tests/fixtures/main-lock-before-752.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-752 — The lock over main appears with its owner, and goes in one step

> **Filed under PROTOCOL §16** (O7) on the coordinator's order. Found by reading, in the look at the other locks for T-P6-750.

## Goal
Whenever a process that has the lock over `main` or is taking it over is killed, the next one gets the lock. Two never have it together.

## Why
`withMainLock` makes the folder `.git/tsl-main.lock`, and writes `owner` into it after that. The release removes `owner` first and the folder second. A takeover moves `owner` away and then writes its own. A process that is killed between two such steps leaves a folder without an owner. Nobody can tell that this one is dead, so it is never taken over: every commit on main and the sentinel wait until somebody removes the folder by hand.

## Scope
1. The lock and its owner appear in one step, and the lock goes in one step.
2. A takeover that was killed half way can be finished by the next one.
3. Copies of the old code in other worktrees use the same lock for a while. New and old together must also never both have it.
4. The sentinel asks `[ -d .git/tsl-main.lock ]`, and that keeps telling the truth.

## Acceptance criteria
- [ ] Rows with many processes at once: never two holders, also when some are killed, and when old and new code compete.
- [ ] A row for a kill between taking and naming the owner, one for a kill in the release, one for a kill in a takeover. The next one gets the lock in each; red before the change.
- [ ] A lock without an owner that this code did not leave is still never taken over.
- [ ] What killed processes leave beside the lock is cleared.

## Log
