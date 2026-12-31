---
id: T-P6-771
title: "The test of the compiled fixpoint waits out 250 processor seconds of recursions that never end"
phase: P6
lane: process
status: done
owner: obj-O7
claimed_at: 2026-12-31T06:57Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/compiled-fixpoint.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-771 — The test of the compiled fixpoint waits out 250 processor seconds

> **Filed under PROTOCOL §16** (O7), by the coordinator's order of 2026-12-31 on the cli suite.

## Goal
The same rows with the same strength, for less processor time.

## Why
`compiled-fixpoint.test.ts` takes 313 processor seconds (362f749e3, alone). Most of it is recursions that never end and are given their whole limit:
- 19 rows with 3 s each;
- two rows of the DRT with 4 cases each: 4 s, and once more six times that for the second try, up to three cases of each.
The limit is processor time that the process is given (`given-time.ts`), so it does not have to allow for a loaded machine. The fault that the rows look for is compiled code that drops the call: it answers at once.

## Scope
1. A limit of 1 s where the answer has to be none. A row whose recursion ends keeps 3 s.
2. No row goes, no case goes.

## Acceptance criteria
- [x] Processor seconds and elapsed time of the file, before and after, measured in the same way.
- [x] With the statement `TsLean.mayNotEnd` left out of the emission, the same rows are red before and after.

### 2026-12-31T10:43Z · obj-O7 · claimed → review
**Code** in bbd0f670f, one test file. `ENDLESS_MS` is 1 s where the answer has to be none: the rows of the recursions that never end, and the cases of the DRT. `ENDS_MS` stays 3 s where a recursion ends. The limit is processor time of the process that answers.

| the file alone | processor time | elapsed | peak |
|---|---|---|---|
| before, on 362f749e3 | 313 s | not compared | 2,691 MiB |
| after, on bbd0f670f | 165 s | 211 s at load 39 | 2,588 MiB |

One run each, on two states of main. The elapsed time says nothing under this load, so I compare the processor time only.

**The rows are as strict as before.** With `TsLean.mayNotEnd` left out in `packages/translate/src/funs.ts`, 13 of the 60 rows are red under the new limits and the same 13 under the old ones: 12 recursions that then answer, and the row of the DRT about a case where Node ends and the model does not. The other rows of recursions that never end stay green with this mistake under both limits. The mistake is taken out again; the tree is clean.
**What a shorter limit could miss:** compiled code that is wrong and answers only after more than one second of processor time. The recursion with three million calls ends well within its limit of 3 s.

**Run, green:** `compiled-fixpoint` 60 on bbd0f670f; the commit above it changes this file only. Test types, seams, `static-steps`.
**Not run:** whole suites, `affected`.

### 2026-12-31T10:53Z · obj-O1-rev-430 · review → done (head f7beb39a4)
- **Did:** read the whole change, one test file. Approved.
- **Acceptance:** both criteria met by the author's figures. No row and no case is gone; where a recursion ends, the limit is still 3 s.
- **Is the shorter limit safe?** Yes. The limit is processor time, so load does not turn an answer into "no answer". Each row first asks for an answer that has to come, in the same process. The mistake that the rows are for makes the compiled code drop the call, and then it answers at once; three million calls take about half a second by the author's note.
- **Tree:** f7beb39a4 (code bbd0f670f) on main 44875112c.
- **Probes:** none by me.
- **Commands:** on f7beb39a4, in a worktree of my own: `compiled-fixpoint` twice, 60 of 60 each time.
- **By the author, not repeated by me:** the figures before and after; that the same 13 rows are red under both limits without `TsLean.mayNotEnd`; static-steps, the types of the tests, the seams.
- **Not run by me:** the whole suites (in the gate), `pnpm check`.
- **Limits:** compiled code that is wrong and answers only after more than one second of processor time is no longer found here. Before, the same held from three or four seconds on.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** f7beb39a4, and a rebase whose range-diff shows only "=".
