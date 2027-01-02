---
id: T-P6-880
title: "A search of the front end that takes 3 s needs up to 184 s now and then under Node 22"
phase: P6
lane: front
status: in-progress
owner: obj-O1
claimed_at: 2027-01-02T07:35Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/test/changed-built-in.test.ts"
  - "packages/front/test/script-files.test.ts"
  - "packages/front/test/shown-target.test.ts"
  - "scripts/lib/gate-rules.mjs"
  - "tests/realms-apart.test.ts"
  - "tests/support/realms.mjs"
  - "tests/support/realms.d.mts"
  - "tests/support/realms-thread.mjs"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-880 — A search of the front end that takes 3 s needs up to 184 s now and then under Node 22

> **Filed 2027-01-02 under PROTOCOL §16** (O1) by obj-O1, by order of the coordinator, from GitHub's complete runs 53223225566 and 53246322338.

## Goal

The time that a user waits for the front end depends on the program, and not on what the same process did before.

## Why

- The row "a function of the library out of an object that the program has made > is none where the program says what it is" of `packages/front/test/shown-target.test.ts` took 119.3 s at e673fc266, 6.6 s at 91f3703a0, 7.1 s at b143d3b04 and 183.9 s (red) at 0eb764f1c. The two long times differ, so no limit ended a wait.
- In a box like GitHub's (Ubuntu 26.04, Node 22.22.0, six processors) the row took 9.9 s and 20.3 s in the first two runs, the row before it, with twice the lines, 7.6 s and 8.4 s. Alone it takes 2 to 3 s.
- While it stands, no process waits: the checker is idle, the memory stays the same, and our own plain walks over the syntax use one whole processor.

## Instructions

1. Find what makes the same code so much slower, with a profile of the row in the box.
2. Repair the cause in the front end, or in the test if only the test makes it.
3. A row that fails each time without the repair. No limit goes up, and no row goes away.

## Acceptance criteria

- [ ] The cause, shown by a measurement with and without it
- [ ] A row that fails each time without the repair
- [ ] Times of the row in ten runs in the box, before and after

## Out of scope

- The limits of other rows

## Handoff log

(none yet)
