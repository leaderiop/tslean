---
id: T-P6-686
title: "The checks of held functions and of declared types go through the whole file for each function, so a long file takes 5 to 8 times the steps for 4 times the lines"
phase: P6
lane: front
status: claimed
owner: obj-O7
claimed_at: 2026-12-30T02:48Z
size: S
priority: critical-path
depends_on: [T-P6-640, T-P6-554]
human_gate: null
touches:
  - "packages/front/src/held-early.ts"
  - "packages/front/src/declared-types.ts"
  - "packages/front/src/type-predicates.ts"
  - "packages/front/src/lower/syntax-shape.ts"
  - "packages/front/test/places-in-order.test.ts"
  - "packages/front/test/held-early.test.ts"
  - "packages/front/test/declared-types.test.ts"
  - "packages/front/test/same-node-guard.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-686 — The steps of two checks grow with the square of a file

## Goal
The checks of T-P6-640 (`held-early.ts`) and T-P6-554 (`declared-types.ts`) say what they said before, and their steps grow as the file does.

## Why
`packages/front/test/long-programs.test.ts` allows five times the steps for four times the program. Six of its 57 rows are red on the join of the two tasks, at 5.4 to 8.5. For each function both checks go through all statements of its file, and `held-early.ts` goes through all code that runs for each value that a function reaches.

## Instructions
1. Statements of a file are in order and do not overlap, so the one that a node stands in is found by halves. Both files use one helper.
2. What a unit reaches is found once for units that name each other, and the first code that can hold a function is found once per file.
3. The limit of the test stays at 5.

## Acceptance criteria
- [ ] All 57 rows of `long-programs.test.ts` are green with the limit at 5
- [ ] The six shapes are counted at 60, 240 and 960, and what still grows faster than the file is named
- [ ] The answers are equal: on all our programs, and on random programs with import cycles, code that throws and both kinds of modules
- [ ] Each new search is held against a search through everything

## Handoff log
