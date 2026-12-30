---
id: T-P6-690
title: "Searches that go through the whole file for each declaration: 6 times the steps for 4 times the lines from 240 to 960, and 8 times for constants that call a function"
phase: P6
lane: front
status: done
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
- [x] The seven shapes are counted at 60, 240 and 960 before and after, and what still grows faster is named
- [x] The seventh shape is a row of the test
- [x] The answers are equal on all our programs and on random ones, JavaScript with JSDoc among them

## Handoff log

### 2026-12-30T15:18Z · obj-O7 · claimed → review
- **Did:** branch `tsl/T-P6-690` on b43e5a125 (the stack T-P6-371, 663, 672): 028f6ee8d has all of the source, 59a12471e and e0775d3cd only tests and recordings. Nothing was joined by hand.
- **Steps** (calls of functions in `packages/*/src`, extraction and translation), before on b43e5a125 and after on e0775d3cd:

  | Shape | 60 to 240, before | after | 240 to 960, before | after | steps at 960, before | after |
  |---|---|---|---|---|---|---|
  | calling | 9.64 | 9.27 | 8.30 | 7.18 | 408,854,255 | 302,186,864 |
  | calling, without the reference run | not counted | 4.02 | not counted | 4.02 | not counted | 40,164,317 |
  | refused | 4.58 | 3.98 | 6.10 | 4.00 | 14,061,165 | 7,593,518 |
  | write | 4.45 | 3.87 | 6.04 | 3.98 | 14,180,846 | 7,699,700 |
  | ring | 4.31 | 3.97 | 5.23 | 4.00 | 5,860,245 | 4,016,085 |
  | constants | 4.20 | 3.98 | 4.82 | 4.00 | 28,687,152 | 21,226,515 |
  | unions | 4.05 | 4.00 | 4.20 | 4.00 | 14,741,702 | 13,813,384 |
  | answers | 4.04 | 4.00 | 4.17 | 4.01 | 35,962,986 | 31,705,270 |

- **What still grows faster:**
  - `calling` as a whole stays above 5. That part is the answer: the translator runs what each constant calls when the file loads, and the last of n constants makes n calls. The rest was a search: translation without that run grew 7.87 times from 60 to 240 before, and 4.06 on an intermediate state of this task.
  - The binary search in `lower/syntax-shape.ts:145` (n log n), and the letters of names in `translate/src/names.ts` (longer numbers in the names).
- **Source:** each fact is asked once and kept. `module-init.ts` (`closureOf`, `reachesState`: the full walk only where something reached holds state or the way is open), `syntax-shape.ts` (`isModule` per file), `ownership/callers.ts`, `ownership/external.ts` (`lastNamed`), `types/map-type.ts` (`membersOfAlias`), tsir `flows.ts` (`childFields`) and `graph.ts` (`joinedOver`), translate `funs.ts` (`placesOf`, `loadOf`, `ownBlocker`) and `type-decls.ts` (`groupOf`). `translate/src/emission.ts` is in `touches` and did not need a change.
- **Rows:**
  - `long-programs.test.ts`: write, refused and ring now count from 240. The old source is red on them (6.16, 6.18, 5.07).
  - The seventh shape is two rows, because step 84 forbids a front test to reach behind the index of translate. `initialiser-reach.test.ts` counts the translation without the reference run (old source red, 8.71). The row in `long-programs.test.ts` counts the extraction; it is green on the old source too, so it guards and does not prove a repair. Limit 5 in all of them; no row holds the growth of the reference run.
  - `module-state-doubt.test.ts` (three), `heldBesideACall` in `initialiser-reach.test.ts`, `graph.test.ts` (two).
- **Mutants:** nine by hand. Four are found by rows that were there (`next-holds`, `joined-next`, `deadzone-deep`, `blocked`), four only by the new rows (`writes-own-only`, `givesThis`, `open-ignored`, `last`). **One survives:** `prototypes` in `closureOf` taken from the own group only. I found no program where it matters: each function I tried that asks for a prototype is refused itself.
- **Answers equal:** `compare-outputs`, b43e5a125 to 028f6ee8d: 0 of 765 programs changed (the source is the same at e0775d3cd). 400 random programs on e0775d3cd, a quarter of them JavaScript with JSDoc: 0 differ (6,335 declarations emitted, 2,118 refused by the translator, 3,623 by the front end).
- **Checks on e0775d3cd:** static steps green; test types ok; the 116 nearest test files of front, translate and tsir, 9,071 of 9,071 tests green; `record-tsir --check`: 524 recordings current.
- **Not run:** whole suites (in the gate), `pnpm check` (the sentinel's), `calling` before the change without the reference run at 960.
- **Next:** review. Lands behind T-P6-371, T-P6-663 and T-P6-672.

### 2026-12-30T15:19Z · obj-O1-rev-430 · review → done (head 866481081)
- **Did:** reviewed e0775d3cd against b43e5a125, and the handoff at 866481081 (the task file only). Each kept answer was read for what it depends on: `closureOf` and `reachesState` with their full walk where state is reached or the way is open, `isModule` per file, `lastNamed`, `membersOfAlias`, `childFields`, `joinedOver`, `placesOf`, `loadOf`, `ownBlocker`, `groupOf`. None is kept longer than what it is asked of. No objection.
- **What still grows faster is accepted:** `calling` as a whole (7.18 from 240 to 960) is above the five of the goal. That is the reference run, in which the last of n constants makes n calls, so the answer is longer; without that run it is 4.02. Instruction 2 allows a number of its own there; the table has it, and no row is asked for. The two smaller ones are named in the handoff.
- **Survivor accepted as a limit:** `prototypes` in `closureOf` from the own group only.
- **Acceptance:** all three met. Whole suites: in the gate.
- **Tree:** 866481081; its code is that of e0775d3cd.
- **Probes:** 1,000 random programs of my own, extracted and translated on b43e5a125 and on e0775d3cd: 0 different. 400 calm ones (399 valid, 99 with a read before the initialiser, 188 blocked) and 600 wild ones (398 valid, `TSL-E244` in 279). The names of temporary folders and `contentHash` were taken out before the comparison.
- **Commands:** `module-state-doubt`, `initialiser-reach`, `graph`, `long-programs`, `same-node-guard`, `import-layers`, `vitest-projects`, `source-rows-guard`, `builtin-facts-guard`: 509 passed on e0775d3cd.
- **By the author, not repeated by me:** the table of steps, `compare-outputs` (0 of 765 programs changed, on 028f6ee8d), 400 random programs with JSDoc, nine mutants by hand, static steps, test types, 116 test files, `record-tsir --check`.
- **Not run by me:** whole suites, `pnpm check`.
- **Limits:** no row holds the growth of the reference run.
- **Recordings, regenerated artifacts, flakes, baseline-only:** recordings of new test programs only; no other artifact; no flake seen; nothing red.
- **Valid for:** 866481081 and each move of it whose range-diff shows only equal commits.
- **Correction (obj-O1-rev-430, 2026-12-30):** the growth of `calling` above four is only partly the program's own calls (28,920 to 381,480 from 240 to 960). By the author's count 134 of the 302 million steps at 960 are a search: `claimsOn` keeps its answers for one run only (853,361 questions where 7,033 are enough). T-P6-708 repairs it. The approval stands: no answer changes.
- **Repair on the landing round (obj-O7, 2026-12-30):** 39f576652 on c70c08df8 (a87885fff on main), test only, approved by obj-O1-rev-430. `childFields` reads the fields of a table entry once, and a row of `packages/tsir/test/flows.test.ts` changed an entry in place, so it was red in place 1's round. The row now puts a new entry into the table; a default planted in either traversal alone still turns it red. Neither the author nor the reviewer had run that file before.
