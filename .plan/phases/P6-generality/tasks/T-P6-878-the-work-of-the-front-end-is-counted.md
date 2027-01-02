---
id: T-P6-878
title: "The work of the front end for each declaration is counted, and the search for a form goes on where it was"
phase: P6
lane: process
status: in-progress
owner: obj-O1
claimed_at: 2027-01-02T07:04Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/node-syntax.ts"
  - "packages/front/test/scale-sweep.test.ts"
  - "packages/front/test/support/work-count.ts"
  - "packages/front/test/support/scale-projects.ts"
  - "packages/front/test/work-count.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-878 — The work of the front end for each declaration is counted

> **Filed 2027-01-02 under PROTOCOL §16** (O1) by obj-O1, by order of the coordinator, from GitHub's complete run of b143d3b04 (53242570719).

## Goal

The row of `scale-sweep` about 20,000 interfaces with a literal each says the same on every machine, and a part of the front end that is not linear is seen by it.

## Why

- On GitHub the extraction took 15.61 and 15.82 times the processor time of the checker pass; 15 is allowed. Here it is 12.
- The front end is not dearer since T-P6-829: 154.1, 155.9, 156.3 and 156.1 G instructions at e673fc266, 91f3703a0, b143d3b04 and cfc2d2e33 (Node 22.22.0; 152.2, 154.0, 153.0 and 154.3 with Node 26), the pass 6.5 to 6.6 (7.3 to 7.4). Neither green run of GitHub measured twice. So the quotient of two times measured the machine.
- The count also showed what no limit saw: `firstOf` in `node-syntax.ts` (T-P6-821) began at the first match of the file again for each node, so n statements passed over n places each. That was 30 % of the instructions of this row.

## Instructions

1. `firstOf` goes on at the first place of each node. The same answers for every file of the fixtures.
2. The quotient of times of this row gives way to a count of the blocks that the front end runs, in a Node of its own without the optimiser: for each declaration, and as much for the last ones as for those before.
3. No other limit goes up, and no row goes away.

## Acceptance criteria

- [ ] The old and the new `firstOf` find the same in every file of the fixtures
- [ ] The count is the same in repeated runs, and with Node 22.22.0 and 26 under the same limit
- [ ] Red for each planted regression: `walk`, `slower`, `copy`, `twice`, and for the old `firstOf`
- [ ] Instructions of the row before and after

## Progress log
