---
id: T-P6-750
title: "A run of the queue does not die when another one takes a place at the moment it is given back"
phase: P6
lane: process
status: claimed
owner: obj-O7
claimed_at: 2026-12-30T23:59Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/check-slots.mjs"
  - "tests/check-slots.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-750 — A place of the queue is given back in one step

> **Filed 2026-12-30T23:59Z under PROTOCOL §16** (O7) on the coordinator's order, from a red row in main's complete run on 3a0486f44.

## Goal
A run of `heavy.mjs` starts its command, and ends with the result of it, whatever other runs do to the queue at that moment.

## Why
`tests/heavy-queue.test.ts`, "many waiters that find the same free place never admit more than the limit", was red after 2,078 ms.

`release` of `scripts/lib/check-slots.mjs` removed the folder of a place where it stood: first `owner.json`, then the folder. A rename onto an empty folder succeeds, so another run could take the place in between. The removal then ended with ENOTEMPTY, which `force: true` does not hide, and the run that gave the place back died. The inner gate, which each waiter holds for a moment before it is admitted, is given back the most often: a run that died there never started its command. The code is as old as the places themselves (T-TRK-02).

The row with the output of each run kept was red in 1 of 25 rounds on main: 14 lines in place of 16, a peak of 4, one exit code 1 with ENOTEMPTY at `gate/slot-0`. The queue never admitted too many.

## Scope
1. The folder is moved to a name of its own first, which frees the place in one step, and is removed there.
2. A run that is killed between the two leaves that folder: it is no place and no waiter, and the next run removes it.
3. The other places where a lock, a place or a record is given back are looked through for the same pattern.

## Acceptance criteria
- [ ] A row: another process takes the place at the moment of the release, and the release does not throw; red before the change.
- [ ] A row: a run killed between the two steps leaves no place taken and no waiter, and the next run clears the folder.
- [ ] The log says for each other lock, place and record whether it can meet this.

## Log
