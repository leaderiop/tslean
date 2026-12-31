---
id: T-P6-771
title: "The test of the compiled fixpoint waits out 250 processor seconds of recursions that never end"
phase: P6
lane: process
status: claimed
owner: obj-O7
claimed_at: 2026-12-31T06:57Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/compiled-fixpoint.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-771 — The test of the compiled fixpoint waits out 250 processor seconds

> **Filed under PROTOCOL §16** (O7), by the coordinator's order of 2026-12-31 on the cli suite.

## Goal
The same rows with the same strength, for less processor time.

## Why
`compiled-fixpoint.test.ts` takes 313 processor seconds (362f749e3, alone). Most of it is recursions that never end and are given their whole limit:
- 19 rows with 3 s each;
- two rows of the DRT with 4 cases each: 4 s, and once more six times that for the second try, up to three cases of each.
The limit is processor time that the process is given (`given-time.ts`), so it does not have to allow for a loaded machine. The fault that the rows look for is compiled code that drops the call: it answers at once.

## Scope
1. A limit of 1 s where the answer has to be none. A row whose recursion ends keeps 3 s.
2. No row goes, no case goes.

## Acceptance criteria
- [ ] Processor seconds and elapsed time of the file, before and after, measured in the same way.
- [ ] With the statement `TsLean.mayNotEnd` left out of the emission, the same rows are red before and after.
