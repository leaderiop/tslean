---
id: T-P6-556
title: "The search for the ways of an object out of the program names a way too many where objects lie in each other in a ring"
phase: P6
lane: front
status: in-progress
owner: obj-O9
claimed_at: 2026-12-29T23:45Z
size: S
priority: normal
depends_on: [T-P6-555]
human_gate: null
touches:
  - "packages/front/src/object-names.ts"
  - "packages/front/test/object-names.test.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
---

# T-P6-556 — Only the ways out that there are

> **Filed 2026-12-28T19:29Z under PROTOCOL §16** by obj-O7, a slice of O9; found by T-P6-555.

## Goal
`endsOf` finds exactly the ways out that the definition in its test has.

## Why
With random cases that are all different, 66 of 6,000 have a way more than the definition; over six seeds 452 of 36,000. **No way is ever missing**, so no assumption is missing. A way too many can put an assumption into a report that the program does not need.

The smallest case: value 4 is written into place 1, place 1 comes to 4 and place 2 comes to 4, value 3 is written into 2, and 2 is given out. By the definition 1 stays; `endsOf` lets it out. As a program: `a.next = k ? a : b; b.next = c; run(b)`. The names of 1 and 2 become one group there, although only a value lies between them.

Twelve programs of such shapes were tried by hand. Every one is refused before the question comes up (TSL-E314, TSL-E313, TSL-E214), so no accepted program is known that shows it.

## Instructions
1. Find an accepted program that shows it. If there is none, say why in the comment of `Names` and keep the number in the test.
2. If there is one, repair `Names` without giving up its cost of one step for each value (T-P6-302).

## Acceptance criteria
- [ ] `object-names.test.ts` states 0 cases with a way too many, or the reason why they cannot come from a program.

## Handoff notes

### 2026-12-29T23:45Z · obj-O9 · todo → in-progress
- Branch `tsl/T-P6-556` stands on `tsl/T-P6-311`. First a search by machine: generated programs, and `endsOf` compared with the definition on the graph of each that is accepted.
