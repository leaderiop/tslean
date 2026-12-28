---
id: T-P6-581
title: "A test helper that replaces a member of a shared object takes it back whole"
phase: P6
lane: process
status: claimed
owner: obj-O2
claimed_at: 2026-12-28T23:53Z
size: S
priority: critical-path
depends_on: [T-P6-464]
human_gate: null
touches:
  - "packages/translate/test/support/planted.ts"
  - "packages/translate/test/a-defect-refuses-one-declaration.test.ts"
  - "tests/test-reuse-during.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-581 — A replaced member is taken back

> **Filed 2026-12-28T23:53Z under PROTOCOL §16** by obj-O2, on the coordinator's order: main's full check on 9c71f40be was red.

## Goal
No test file changes what a later file of the same worker sees.

## Why
- `packages/translate/test/mutation-emit-translation.test.ts`, "holds every declaration attempted, once, in emit order; reset empties it", was red in the full check and green alone.
- The files of one worker share their modules (`isolate: false`). `plant` of `support/planted.ts` replaces `emissionLog.push` and put it back by assignment. An array inherits `push`, so the log kept a member `push` of its own, and `expect(emissionLog).toEqual([])` counts it: `expected [ , push: [Function push] ] to deeply equal []`.
- It is not a leftover entry: `translate` empties the log when it starts.

## Instructions
1. `plant` deletes the member, with a row that is red before.
2. Look by rule for the same fault in all test files and helpers; repair what is found.

## Acceptance criteria
- [ ] The two files in one worker, the planting one first: red before, green after
- [ ] The new row is red with the old helper
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
