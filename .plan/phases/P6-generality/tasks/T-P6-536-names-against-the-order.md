---
id: T-P6-536
title: "A function whose names take their values against the order of its statements costs the cube of its length: what a name can be is found by rounds over all statements"
phase: P6
lane: front
status: in-progress
owner: obj-O7
claimed_at: 2026-12-28T18:03Z
size: S
priority: normal
depends_on: [T-P6-523]
human_gate: null
touches:
  - "packages/front/src/foreign-writes.ts"
  - "packages/front/src/effects.ts"
  - "packages/front/test/long-programs.test.ts"
  - "packages/smt/src/encode.ts"
  - "packages/smt/test/encode.test.ts"
  - "packages/translate/src/dead-functions.ts"
  - "packages/tsir/src/graph.ts"
  - "packages/tsir/test/graph.test.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
---

# T-P6-536 — What a name can be is found once for each change

> **Filed 2026-12-28T17:46Z under PROTOCOL §16** by obj-O7, a slice of O7, on the coordinator's order; found by reading for T-P6-530 and then measured.

## Goal
What the names of a function can be is found in a time that grows with its statements, in whatever order they stand.

## Why
`let a0: P = { n: 0 }` … `let an: P = { n: n }`, then `a0 = a1`, `a1 = a2`, …, `an = p`. Processor time at 3f2b23e86, one run each:

| n | `foreignWriteAssumptions` | `paramMutationFacts` | whole extraction and translation |
| --- | --- | --- | --- |
| 200 | 0.81 s | 0.36 s | 1.9 to 2.5 s |
| 400 | 6.50 s | 1.09 s | 9.9 to 11.6 s |
| 800 | 56.86 s | 5.40 s | 70 to 82 s |

The same assignments the other way round (`an = p` first) take 0.21 s of 1.98 s at 800. Each round goes over all statements and tells one more name.

## Read first
- `packages/front/src/foreign-writes.ts` (`#bindAll`), `packages/front/src/effects.ts` (`paramMutationFacts`)
- `packages/tsir/src/graph.ts` (`settle`)

## Instructions
1. Visit a flow again only when a name it reads has changed.
2. Compare the answers with those of the rounds on generated functions: circles, containers, loops, callbacks. The rounds stay in the test only.
3. Measure the other loops of this shape against the order they go in, and repair one here only if it is slow in the same way: `foreign-writes.ts` (`known.from.size`), `foreign-reach.ts` (`#calls.reverse`), `dead-functions.ts` (two), `smt/src/encode.ts` (`progress`).

## Acceptance criteria
- [ ] Four times as many assignments against the order take less than five times the steps; the row is red on the old code.
- [ ] No outcome, no assumption and no Lean text of a recorded or generated program changes.

## Out of scope
- `held-types.ts#settle`: at most 0.01 s for a ring of 400 record types.

## Handoff notes

### 2026-12-28T18:03Z · obj-O7 · claimed
- Branch `tsl/O7-work-lists`, on the head of T-P6-523 (3f2b23e86).
- `encode.ts` and the two loops of `dead-functions.ts` are repaired too. `foreign-reach.ts` stays: 0.9 s at 1,600 functions, and its rounds decide which reason an assumption names.
