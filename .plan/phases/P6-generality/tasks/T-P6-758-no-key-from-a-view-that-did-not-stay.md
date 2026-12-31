---
id: T-P6-758
title: "A test file whose view did not stay as it was made gets no key, and a row of the gate rests on no order"
phase: P6
lane: process
status: in-progress
owner: obj-O7-rev-421
claimed_at: 2026-12-31T02:15Z
size: S
priority: normal
depends_on: ["T-P6-756"]
human_gate: null
touches:
  - "scripts/lib/declared-inputs.mjs"
  - "scripts/test-record.mjs"
  - "tests/declared-inputs.test.ts"
  - "tests/gate-together-made.test.ts"
  - "tests/support/gate-world.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-758 — No key from a view that did not stay

> **Filed 2026-12-31T02:15Z under PROTOCOL §16** (O7) on the coordinator's order, from a trial of T-P6-756 and a finding of the review of T-P6-755. It lands after the round that has T-P6-756.

## Goal
A key says that a test file reads nothing outside its list. It is given only when the view that shows it was there, unchanged, for both runs.

## Why
With the view taken away in the first run, the real files show through. A test that reads a file outside its list, and is green without it too, then got a key. No clearing does that to a living run today; a process number that is given out again could.
The row of `tests/gate-together-made.test.ts` "nothing moves: it ran once, in the gate and not before it" compares the order of two starts that begin together. It was red once under load.

## Scope
1. No key, and the reason said, when files of a view are gone or others took their place at the end of either run.
2. The row says who started the check, not when.

## Acceptance criteria
- [ ] Rows for a view that goes in the first run, for one that loses files in the second, and for one that is exchanged; each has a key on the code before.
- [ ] The row of the gate is green in every order of the two starts, and red when the check runs before the gate.
