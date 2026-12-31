---
id: T-P6-755
title: "The tests that name or reach a script are found in one reading of the code, also when somebody asks about every script"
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
  - "scripts/lib/gate-rules.mjs"
  - "scripts/affected-tests.mjs"
  - "tests/affected-tests.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-755 — One reading for all scripts

> **Filed 2026-12-31T01:47Z under PROTOCOL §16** (O7) on the coordinator's order, from a red `source-rows` of landing place 2.

## Goal
`readersOf` for every script costs little more than for one.

## Why
The row "each script has a test that names or reaches it" (T-P6-566) went over its 120 s in the night of 2026-12-31 and ended five suites with it. Place 2 measured about 10.4 s of processor time for it, and 104 s by the clock at a load of 108 to 110. `testsThatName` read every script and every test again for each question, two questions for each script.

## Scope
1. What is read, and which file holds a name, is found once and handed to each question. The limit of the row stays.
2. Nothing is kept for a caller that did not ask for it: the files can change between two questions.

## Acceptance criteria
- [ ] The answers for all scripts and helpers are the same before and after.
- [ ] Named: what the time by the clock was spent on; processor seconds and seconds by the clock of the row, before and after.
- [ ] Named: how much faster `affected-tests` answers.
