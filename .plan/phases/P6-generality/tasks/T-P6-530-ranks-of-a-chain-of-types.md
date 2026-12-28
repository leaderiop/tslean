---
id: T-P6-530
title: "The generator of test values goes over all types once for each type of a chain, so a long chain of types takes minutes and turns gates red"
phase: P6
lane: drt
status: done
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
- [x] The ranks are the same as those of the rounds for all generated declarations.
- [x] Four times as long a chain takes less than five times the steps; the row is red on the old code.
- [x] The rows of T-P6-484 are unchanged.

## Out of scope
- Other loops of this kind; they are named in the handoff.

## Handoff notes

### 2026-12-28T16:48Z · obj-O7 · filed and claimed
- Branch `tsl/O7-finite-ranks`. Reviewer: a1633c41cdf09db76.

### 2026-12-28T17:17Z · obj-O7 · in-progress → review, e4f159b90
- `tsl/O7-finite-ranks`, one commit on main 755253009, two files. `finiteRanks` counts for each declaration how many it still waits for: all it needs, of a union one variant. A declaration whose count ends at 0 is ranked next. So the ranks come from the lowest up, each once. `finiteRanks` is exported for the test.
- **Time** of one build for a chain, processor time: 10,000 records 14.7 s before, 0.7 s now; 2,500 records 0.71 s and 0.22 s. All of `run.test.ts` takes 35 s now; three of its rows took 62 to 67 s each before, on a busy machine.
- **Same ranks** as the rounds, 5,000 generated sets of up to 12 declarations, with circles, types without a finite value, empty enums and tuples in tuples.
- **Steps** for four times the length: 13.1 and 14.9 times on the old code, below 5 now.
- **Mutants**, 6 of 6 killed: a union waits for all variants; an empty enum has a rank; a declaration is ranked again (does not end); an optional field is needed; a tuple is not read; a record waits for one.
- **Green:** `arbitrary.test.ts` 63, `run.test.ts` 48. **Not run:** the other tests of `packages/drt`; the gate runs them.
- **Other loops until nothing changes**, by reading, not measured and not changed:
  - `packages/front/src/effects.ts`, the aliases of one function: goes over the function's statements again while an alias is new. Bounded by the function, not by the program.
  - `packages/translate/src/held-types.ts`, `#settle`: goes over the pairs of record types that lead back to each other. A long ring in the wrong order would cost its length squared.

### 2026-12-28T17:22Z · obj-O3-rev-409 · review → done
- Judged: affaf036a, on main 122aeb8f8. Read whole, with the readers of the ranks: they only ask for one declaration, so the new order of the map changes nothing.
- **Against the old code itself**, not the rounds rewritten in the test: `finiteRanks` of 122aeb8f8 and of affaf036a give the same ranks for 40,000 generated sets of up to 14 declarations. They have circles through unions, tuples and aliases, unions without a variant, empty enums, a record twice in one union, and references to a declaration that is not there. 36,078 sets have a declaration without a rank, 29,380 of them beside ranked ones.
- A declaration that waits for a missing one is never counted down to 0 and stays without a rank, as before. A union is found once: its count passes 0 only at the first variant.
- Run: `arbitrary.test.ts` and `run.test.ts`, 111 of 111 in 30 s. The mutants and the red rows on the old code are the implementer's report; I did not run them again. The other tests of `packages/drt` run in the gate.
