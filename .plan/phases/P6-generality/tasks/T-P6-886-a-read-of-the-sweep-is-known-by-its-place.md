---
id: T-P6-886
title: "A read of the panic sweep is known by its place in the script, and a question that two tests ask is run once"
phase: P6
lane: process
status: in-progress
owner: obj-O1
claimed_at: 2027-01-02T09:14Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/test/support/whole-stack.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/lower-panic-fixtures.test.ts"
  - "packages/front/test/sweep-program-reuse.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-886 — A read of the panic sweep is known by its place

> **Filed 2027-01-02 under PROTOCOL §16** (O1) by obj-O1, by order of the coordinator, from the profile of `lower-panic-fixtures` for T-P6-851.

## Goal

The panic sweeps cost less for the same questions and the same judgement.

## Why

- Each of several hundred thousand reads asks which line of our code it comes from. The answer is kept by the text of the stack, and V8 writes that text anew each time. In a trial the key by script and place took the sweep from 257.4 to 236.5 G instructions, 8 %, with the same key for each read.
- 27 questions are asked by the sweep and by a test of their own, `panic-match` (25) and `overloaded-functions` (2): 9 s of about 1,300.

## Acceptance criteria

- [ ] Each read has the same key as with the text of its stack, over the whole of the four sweep files
- [ ] Only the two callers in the sweep use the place
- [ ] The 27 questions are run once, and each test keeps its own judgement, alone and in both orders
- [ ] Instructions before and after

## Progress log
