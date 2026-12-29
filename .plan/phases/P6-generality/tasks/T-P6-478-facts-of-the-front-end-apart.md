---
id: T-P6-478
title: "A fact that only the front end reads makes the tests of every other package run again"
phase: P6
lane: front
status: dropped
owner: null
claimed_at: null
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/src/builtins/front-facts.ts"
  - "packages/tsir/package.json"
  - "packages/front/src/builtin-at.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-478 — The facts that only the front end reads have a module of their own

> **Filed 2026-12-28T06:51Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order. Built after the first two landing trains of 2026-12-28, which change the catalogue.

> **Priority normal since 2026-12-29**, by the coordinator's decision after the count in the handoff log: to do before the next series of facts that only the front end reads.

## Goal
A new fact about a built-in that only the front end reads makes no test of `translate`, `drt`, `smt` or `cli` run that does not load the front end.

## Why
`packages/tsir/src/builtins/catalogue.ts` reaches about 870 of 970 test files. Over eleven landings (the last ten and the gate of T-P6-455/457), four changed it for facts of the front end only. With those facts apart, the mean landing asks for 465 files instead of 602 and about 9,660 processor seconds instead of 10,930; for a8006a580, 420 files instead of 891. Computed from the recorded inputs, not from runs.

## Instructions
1. By a search for their names, only `packages/front/src` reads `returnsOperand`, `duplicatesSlots`, `retainsArgs`, `membership`, `onlyCalls`, `choosesThisAt`, `nullPrototype` and `handsOnNothing`. Let the type checker prove it: a reader outside the front end must not compile. `rebinds` stays in the catalogue: `packages/translate/src/builders.ts` reads it too.
2. Move them, with their tables and tests, to a module that the index of `builtins` does not load. Nothing is declared unimportant: what does not need the facts does not load them.
3. A built-in without a row keeps the careful default it has today, in the new module too.
4. Complete `touches` in the claim with the callers.

## Acceptance criteria
- [ ] Every fact of every member is the same before and after
- [ ] The static import graph: no test file reaches the new module but through `packages/front/src` or by naming it
- [ ] The number of test files that a change of one such fact reaches, before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T00:18Z · obj-O2 · counted, not taken
- What such changes cost, computed from the kept records (1,086 test files, 20,660 s, the time of each file alone) and the files each landing changed; no test was run. A change of the catalogue reaches 954 files, 18,661 s; 529 of them, 9,098 s, do not load the front end.
- Four landings added a fact that only the front end reads: 2288dc63d (`nullPrototype`), 47263abef (`onlyCalls`), 6793d72f8 (`choosesThisAt`), acbdd6c48 (`handsOnNothing`). With the facts apart they would have asked for 27,107 s less, all between 27 December 22:29 and 28 December 07:05.
- Of the test time of all landings: 2.1 % since 26 December (130 landings), 3.5 % since the 27th (72), 0 % in the 26 landings after acbdd6c48. Only landings are counted, not the runs of authors and reviewers. It is an upper bound: each landing is taken as one run with nothing recorded for its new text.
- Instruction 1 is wrong for `rebinds`: `packages/translate/src/builders.ts` builds its tables from it. That fact stays in the catalogue; the other eight were found in `packages/front/src` only, by a search for their names.

### 2026-12-29T18:10Z · obj-O7 · counted again, not taken: less than 3 % is left (coordinator's question)
- **Since 27 December 00:00:** 91 landings, 444,180 s of tests. 1,604 runs of a test file, 7,817 s, were only for a fact that the front end alone reads: **1.8 %**. Five landings: 27 December 22:29 (586 files, 3,070 s), 28 December 01:24 (182, 300 s), 05:01 (129, 678 s), 07:05 (585, 3,112 s) and 29 December 12:30 (122, 657 s).
- **Since 28 December 07:05**, the last of the four known facts: 44 landings, 231,368 s, one such change (`kindOfLibraryMember` in `held.ts`, which only `shown-value.ts` of the front end reads): 657 s, **0.3 %**. So nothing worth a task is left.
- **Why so little:** a landing holds up to 44 commits, and its other changes ask for about 1,020 of the 1,145 files anyway. The split helps only a landing that changes nothing else outside the front end.
- **What the other tasks take of it:** nothing. T-P6-520 is on main as a shadow mode and skips nothing; the skipping (T-P6-580) is for tests that extract, and these do not load the front end. T-P6-604 is about faults of the runner. T-P6-614 is not on main; it makes the longest files shorter, not the number of files that run.
- **Method:** the newest kept list of inputs of each test file on main (1,145 files, 672 of them read no source of the front end), and the files that each landing changed; commits at most 2 minutes apart are one landing. For the five landings everything under `packages/tsir/src/builtins` was taken out, more than the task would move, so this is an upper bound. No test was run.
- **Limits:** the seconds are the shortest kept duration of each file, not processor time, which the records do not have; they are lower than those of the entry before this one, so compare the shares. The inputs are those of today, also for older landings. Runs of authors and reviewers are not counted. The entry before this one says 3.5 % since the 27th for 72 landings; that was an upper bound by another count.

### 2026-12-29T18:12Z · obj-O7 · todo → dropped
- **Decision:** coordinator, 2026-12-29: 0.3 % of the test time since 28 December. No code was written, and no task depends on it.
