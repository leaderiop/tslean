---
id: T-P6-530
title: "The generator of test values goes over all types once for each type of a chain, so a long chain of types takes minutes and turns gates red"
phase: P6
lane: drt
status: in-progress
owner: obj-O7
claimed_at: 2026-12-28T16:48Z
size: S
priority: critical-path
depends_on: [T-P6-484]
human_gate: null
touches:
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/test/arbitrary.test.ts"
kpis: [TSL-S8]
adrs: []
evidence: []
---

# T-P6-530 — Each type of a chain is ranked once

> **Filed 2026-12-28T16:48Z under PROTOCOL §16** by obj-O7, a slice of O7, on the coordinator's order.

## Goal
To build the generator of a type costs as much as the types it mentions, however long a chain they form.

## Why
Two rows of T-P6-484 in `packages/drt/test/run.test.ts` passed their limit of 120 s in a gate (124 and 145 s, on a busy machine). They start no Lean. They build the generator for a chain of 10,000 records five or six times, and one build takes 14.7 s of processor time: `finiteRanks` goes over all declarations until nothing changes, and each round ranks one more. `tsl drt` pays the same for each function that takes such a type.

## Read first
- `packages/drt/src/arbitrary.ts` (`finiteRanks`)

## Instructions
1. Rank a declaration when the last it needs has its rank, and a union when the first of its variants has.
2. Compare with the old rounds on generated declarations, circles and types without a finite value included. The rounds stay in the test only.
3. Count the steps for a chain and for one four times as long.

## Acceptance criteria
- [ ] The ranks are the same as those of the rounds for all generated declarations.
- [ ] Four times as long a chain takes less than five times the steps; the row is red on the old code.
- [ ] The rows of T-P6-484 are unchanged.

## Out of scope
- Other loops of this kind; they are named in the handoff.

## Handoff notes

### 2026-12-28T16:48Z · obj-O7 · filed and claimed
- Branch `tsl/O7-finite-ranks`. Reviewer: a1633c41cdf09db76.
