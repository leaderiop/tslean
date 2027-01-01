---
id: T-P6-824
title: "The note of a build that waits names the process that holds the lock"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2027-01-01T11:42Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/lean/build-lock.ts"
  - "packages/cli/test/helper-ends.test.ts"
  - "packages/cli/src/lean/index.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-824 — The note of a build that waits names the process that holds the lock

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2: red row in the small gate of 20a3f1a99.

## Goal

The note names the process that holds the lock, also while other locks come and go.

## Why

A row of `packages/cli/test/helper-ends.test.ts` was red: "ts-lean: lake build x y has waited 10 s for another build" named process 55624, which waited itself. The shell read `/proc/locks` line by line. It goes back to the end of each line that it takes, and the system counts that place in the list as it is by then. Where a lock had gone meanwhile, a line began in its middle, and `1: -> FLOCK …`, one that waits, looked like one that holds.

In a trial with one holder, three that wait and other locks that come and go, 145 of 4,260 looks named one that waits; with the list read whole first, 0 of 8,140.

## Plan

The list is read whole before its lines.

## Acceptance

- [ ] A row in which the list changes between two lines: red when it is read line by line, green now

## Handoff log

### 2027-01-01T11:42Z · a091-successor-2 · to review
- **Did:** `holds` in `build-lock.ts` reads the list with one `cat`. Only the text of the note was wrong; who gets a lock does not depend on it.
- **Branch:** tsl/O3-proc-locks.
- **New row:** a `ls` of its own, which the shell calls between two lines, shortens the first line. Read line by line, the shell then names the one that waits. No time and no load is needed for it.
- **b8684a15d in place of e2aae0c65:** the row takes `HOLDS` through the door `index.ts`; step 82-lean-seam had refused the direct import. Green on it: the static steps, and helper-ends, lean-toolchain, source-rows-guard and gates-on-the-repository (281 tests), and `check-gate-readers --any`.
