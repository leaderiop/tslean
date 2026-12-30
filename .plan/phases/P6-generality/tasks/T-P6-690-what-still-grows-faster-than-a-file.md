---
id: T-P6-690
title: "Searches that go through the whole file for each declaration: 6 times the steps for 4 times the lines from 240 to 960, and 8 times for constants that call a function"
phase: P6
lane: front
status: claimed
owner: obj-O7
claimed_at: 2026-12-30T13:44Z
size: M
priority: normal
depends_on: [T-P6-686, T-P6-663, T-P6-672]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/ownership/external.ts"
  - "packages/front/src/ownership/callers.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/src/graph.ts"
  - "packages/front/src/lower/syntax-shape.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/type-decls.ts"
  - "packages/translate/src/emission.ts"
  - "packages/front/test/long-programs.test.ts"
  - "packages/front/test/module-state-doubt.test.ts"
  - "packages/translate/test/initialiser-reach.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/tsir/test/graph.test.ts"
  - "packages/tsir/test/flows.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-690 — What still grows faster than a file

## Goal
Four times the program takes at most five times the steps, from 240 to 960 declarations too, for the six shapes of T-P6-686 and for a seventh.

## Why
`packages/front/test/long-programs.test.ts` counts up to a size at which a square is still small. T-P6-686 counted further, all calls in `packages/*/src` on its code:

| Shape | 60 to 240 | 240 to 960 | What grows with the square |
|---|---|---|---|
| calling (new) | 9.69 | 8.32 | tsir `flows.ts:206`, translate `emission.ts:71` (`declsOf`), front `ownership/callers.ts:83` |
| refused | 4.61 | 6.16 | `module-init.ts` `holdsState`, `summary`, `summarise`, and `hasModifier` through them |
| write | 4.48 | 6.10 | the same |
| ring | 4.31 | 5.20 | translate `type-decls.ts:114` |
| constants | 4.21 | 4.83 | tsir `flows.ts:206`, translate `funs.ts:251`, `ownership/external.ts` `searchValue`, `searchName` |
| unions | 4.06 | 4.20 | `types/map-type.ts:431` |
| answers | 4.05 | 4.17 | `lower/syntax-shape.ts:41`; who asks it is not known yet |

The seventh shape is a file in which each constant calls a function when the file loads. For each i:

```ts
const k0: number = Math.max(0, 1)
function r0(n: number): number { return k0 }
export const u0: number = r0(1)
const k1: number = Math.max(1, 1)
function r1(n: number): number { return r0(n) + k1 }
export const u1: number = r1(1)
```

Here `r<i>` reaches i constants, so some answers are as long as the square. Say which part of the growth is the answer and which is the search.

## Instructions
1. The worst first, in the order of the table. Each fact is asked once and its answer kept, or searched in the order of the source (`holdersIn`, `allAround`, `hasOneIn` in `lower/syntax-shape.ts`). In JavaScript the statements of a file are not in that order.
2. The seventh shape becomes a row of `long-programs.test.ts`. The limit stays at 5; where the answer itself is longer, the row says so with its own number.
3. The answers stay equal.

## Acceptance criteria
- [ ] The seven shapes are counted at 60, 240 and 960 before and after, and what still grows faster is named
- [ ] The seventh shape is a row of the test
- [ ] The answers are equal on all our programs and on random ones, JavaScript with JSDoc among them

## Handoff log
