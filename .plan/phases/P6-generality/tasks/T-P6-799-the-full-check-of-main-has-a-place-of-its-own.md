---
id: T-P6-799
title: "The full check of main has a place of its own in the queue and never holds back a landing"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2027-01-01T02:00Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/lib/check-slots.mjs"
  - "scripts/lib/memory-scope.mjs"
  - "scripts/heavy.mjs"
  - "scripts/check-steps/README.md"
  - "tests/memory-scope.test.ts"
  - "tests/support/own-queue.ts"
  - "tests/heavy-queue.test.ts"
  - "tests/heavy-guards.test.ts"
  - "tests/heavy-killed.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-799 — The full check of main has a place of its own in the queue and never holds back a landing

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, on the order of the coordinator after the study of the cli suite.

## Goal

A landing waits for no full check, and the full check waits for no landing.

## Why

On 2027-01-01 the full check of main stood first in the queue from 01:54:55 and waited 1,968 s for one of two suites to end. All that time it held back the landing behind it: the front suite of place 1 waited 1,078 s and the spec-readers 1,224 s. In 36 hours 11 of 46 full checks waited longer than 900 s, and 24 runs of landings longer than 300 s.

## Plan

1. A full check has its own place beside the four of the suites. It starts when its memory is there, without a look at the processor.
2. It has a lower weight than a landing. The weight rises to the normal one when the last full check of main ended more than 60 minutes ago, or when this one has run for a stated time.
3. Copies of the scripts from before this task run beside the new ones in older worktrees. Both must agree on who has the place.
4. The README and PROTOCOL §14 say the new rule.

## Acceptance

- [ ] No full check, live or waiting, holds a run of a landing back; a test for it that is red with the old rule
- [ ] A full check starts beside four suites when the memory is there, and the memory is asked first; numbers from the kept logs show that the memory is enough
- [ ] The weight is low only for a stated time, and normal when main's last answer is older than 60 minutes or not known
- [ ] A holder that dies frees the place; an old and a new copy never both hold it, tested with the real old copy and a private queue
- [ ] Ten rounds before and ten after: the time the front suite waits, and the time from the start of main's full check to its answer

## Handoff log
