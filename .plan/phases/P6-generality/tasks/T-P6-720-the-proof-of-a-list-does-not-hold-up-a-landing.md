---
id: T-P6-720
title: "The second run that proves a list of declared inputs does not hold up a landing"
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-719]
human_gate: null
touches:
  - "scripts/lib/declared-inputs.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/run-check.mjs"
  - "tests/declared-inputs.test.ts"
  - "tests/test-reuse.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-720 — The proof of a list does not hold up a landing

> **Filed 2026-12-30T18:20Z under PROTOCOL §16** (O7) from the study of script-tests that the coordinator ordered.

## Goal
A landing waits for one green run of each script test. The second run, which only proves that a hand-written list of inputs is complete, is made by the check of main.

## Why
Measured in the gate of landing place 1 of 2026-12-30 (7a25e493d; every file ran, as the settings had changed): 1,747 s on the clock, 4,640 s of processor time, 7.8 of 40 GiB of memory. It is the longest suite of that gate.

- 173 test files run alone, four at a time. For the first 580 s these are the same four: test-reuse, kept-results, declared-inputs, test-record.
- The files hold a place for 6,912 s in all. The runs that the output names take 4,963 s of that. 1,872 s are second runs of thirteen files whose inputs are declared by hand (`reads` in `scripts/lib/declared-inputs.mjs`), which the output does not show.
- From these times, longest first, one can work out the clock. With four places it gives 1,728 s, so it fits.

| | Clock, worked out |
|---|---|
| Four places, as now | 1,728 s |
| Eight places | 865 s |
| Eight places, and the second runs not in the landing | 631 s |

Not in the sum: with more at a time each file can take longer on a busy machine.

What the second run is for: the first one runs where every file outside the list is spoiled, the second where nothing but the list is there. Only both together give the record a key, so that a later check may reuse it.

## To decide first (coordinator)
- **For it:** the landing gets about 230 s shorter beside T-P6-719, and saves the processor time of the second runs. No proof is lost: without the second run there is no key, so nobody reuses such a record.
- **Against it:** a list that is not complete is found on main, not in the landing. And the check of main has to run these files itself, both times, where today it can take the record of the landing.

## Scope
1. In a landing a declared file runs once, in the view with the spoiled files. Its record has no key and says why.
2. The check of main makes both runs, as now.
3. The output names the second run and its time, which it hides today.

## Acceptance criteria
- [ ] A row: a landing makes one run, and its record is not reused.
- [ ] A row: the check of main makes both, and an incomplete list is still red there.
- [ ] Clock and processor time of the suite before and after.
