---
id: T-P6-655
title: "The test of the killed run waits until its command ignores TERM, and says its first error"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-29T19:55Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "tests/heavy-queue.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-655 — The killed run waits for its trap

> **Filed and claimed 2026-12-29 under PROTOCOL §16** (O3) by a091-successor-2 on the coordinator's order. Critical: it turned main's full check of 5acbcf600 red without a fault in the code. Reviewer: a868d9042a7000864.

## Goal
"the command group of a killed run keeps the slot too" (tests/heavy-queue.test.ts) is red only for a fault in the code.

## Why
The test knows the command's group as soon as heavy.mjs has written it down. The shell may not have run `trap '' TERM` yet. When the owner is killed then, the TERM of the watchdog ends the shell, and the group is gone. The `finally` ends the group again and throws `kill ESRCH`, which hides the assertion that failed.

## Instructions
1. The shell writes a file after its trap, and the test waits for it.
2. The `finally` does not hide the first error.
3. Look for the same pattern in the other rows of the file.

## Acceptance criteria
- [ ] With a sleep before the trap the old row is red as on main, and the new one is green
- [ ] An assertion that fails in the row is the error that the run says
- [ ] The handoff names the other rows that end a group or trap a signal

## Handoff log
