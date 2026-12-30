---
id: T-P6-736
title: "Three shapes of one body no longer take the square of its length, or more"
phase: P6
lane: front
status: claimed
owner: obj-O7
claimed_at: 2026-12-30T21:17Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/ownership/captures.ts"
  - "packages/front/src/lower/patterns.ts"
  - "packages/front/src/lower/expr/constant-value.ts"
  - "packages/front/src/lower/expr/present.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/long-programs.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-736 — Three shapes of one body that take the square of its length, or more

> **Filed 2026-12-30T21:17Z under PROTOCOL §16** (O7), from the two last lines "Found on the way" of O7 in `.plan/OBJECTIVES.md`, measured again on main.

## Goal
Four times as many of these statements in one body take about four times the steps of the extraction.

## Why
Steps of the front end, counted 2026-12-30, `noUncheckedIndexedAccess` off:

| each line | lines | steps | |
|---|---|---|---|
| `const c1 = xs[1]; if (c1 === undefined) return 1` | 120, 480 | 5.3 and 45.1 million | x8.5 |
| `const c2 = k > 0 ? c0 : c1; c2.v = 1` | 120, 480 | 2.4 and 14.6 million | x6.0 |
| `const a1: V[] = [a0[0]!]; a1[0]!.v = 1` | 8, 16 | 0.3 and 1.0 million | x3.5 for twice as many; 480 lines had not ended after 15 minutes |
| `const c1 = c0` | 120, 480 | 0.9 and 3.4 million | x4.0 |

- The first: `assignedAgain` of `patterns.ts` walks the whole function for each name, and `provenPresent` of `present.ts` goes over every earlier `if` for each read.
- The second and the third: `freshOwned` of `module-init.ts` goes back over all names before for each write, and for a container over the whole function each time. It also takes a name that it meets twice in one question for a ring, so an object of this function's own can be refused as one that may be shared.
- The fourth is linear on main today; its line in the objectives was out of date.

## Scope
1. The assignments of a function are listed once, by name, and each question reads those of its name.
2. The earlier `if`s that leave a statement list are listed once for each list, by the names in their tests.
3. `freshOwned` and `freshContents` judge each name once, and the names of a function are listed once. A name met twice is no ring, and names that hold each other have one answer, whichever is asked about first.

## Acceptance criteria
- [ ] The three shapes are rows of `long-programs.test.ts`, red before the change.
- [ ] A name met twice in one question is judged as when it is met once, and one that holds a shared object is refused as before, whichever name was asked about first.
- [ ] The committed TSIR of the corpus and of the recorded programs is the same.

## Log
