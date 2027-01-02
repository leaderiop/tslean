---
id: T-P6-870
title: "The small programs of a test file are compiled by one compiler and run by one Node"
phase: P6
lane: process
status: done
owner: obj-O1
claimed_at: 2027-01-02T04:05Z
size: S
priority: normal
depends_on: [T-P6-860, T-P6-869]
human_gate: null
touches:
  - "packages/front/test/exports-object.test.ts"
  - "packages/front/test/import-cycles.test.ts"
  - "packages/front/test/programs-in-node.test.ts"
  - "packages/front/test/support/programs-in-node.mjs"
  - "packages/front/test/support/programs-in-node.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-870 — One compiler and one Node for the small programs of a test file

> **Filed 2027-01-02 under PROTOCOL §16** (O1) by obj-O1, by order of the coordinator, from the note in T-P6-851.

## Goal

`exports-object.test.ts` and `import-cycles.test.ts` need less processor time, and check what they check today.

## Why

For each row they start the compiler, Node, and an extraction with a checker of its own (T-P6-851, note of 2027-01-02T03:55Z). They are among the ten slowest files of the front end.

## Instructions

1. A helper that compiles the programs of a file with one `tsc -b`, each as a project of its own, and runs them in one Node, each run in a thread of its own.
2. Both files use it, and the kept checker (`shareChecker`).
3. The same rows, the same values and the same judgements as before.

## Acceptance criteria

- [x] Each row still sees exactly its own program: a program that changes a built-in, ends its process, does not compile or does not end changes nothing for another one. A test holds each of the four.
- [x] The names and the number of the rows are the same as before, and the values that Node gives are too.
- [x] Processor time and started processes of both files, before and after

## Progress log

### 2027-01-02T04:08Z · obj-O1 · in-progress → review
- Did: branch `tsl/O1-slow-fronts`, one commit, 1c2f2b4da on 07aafaa8d (T-P6-869, for `processorMs`; so that task lands first). New `programsInNode` in `support/programs-in-node.ts`: one `tsc -b` with each program as a project of its own, then one Node with a thread of its own for each run. An error of the compiler belongs to the program it names. A run is stopped after 20 s of processor time or 60 s of standing still. Both files also keep the checker (`shareChecker`).
- Numbers, Node 26, before → after. Instructions are the measure: the processor time of one and the same file goes from 87 to 130 s with the load.

| File | Tests | Instructions | Processor time | `tsc` started | Node started for the programs |
|---|---|---|---|---|---|
| exports-object | 377 → 377 | 460.6 G → 305.4 G (-34 %) | 130 s → 85 s | 341 → 2 | 341 → 2 |
| import-cycles | 325 → 325 | 516.1 G → 319.8 G (-38 %) | 154 s → 86 s | 322 → 1 | 1,095 → 1 |

- Without the kept checker it is 358.0 G and 397.6 G. What is left is nearly all extraction.
- Nothing is left behind from one row to the next: all 1,430 runs (322 + 19 + 1,089) were made in the order of the file, in the reverse order, and each alone in a Node of its own. The three outputs are equal for every run, and none failed. That was a trial with a patched helper; the patch is not in the branch. `programs-in-node.test.ts` (4 tests) holds it for good: programs that change `Array.prototype.map`, a global, `process.env` and `process.argv`, that call `process.exit`, throw, do not compile, work for ever or wait for ever, and the ones beside them that look for a change. Every program there has the same file names.
- What two threads do share: the files, the id of the process, and `process.cwd()`, which a thread cannot change.
- The trial was before the limits of the two commands went from the clock to `processorMs`; nothing else of the helper changed after it.
- Names of the rows: the titles in the source and the counts are equal, and the tables of the rows are not in the diff. I did not compare the full list of names of an old and a new run.
- Ran: the three files with Node 26 and 22.22.0, 706 of 706 each. Of the nine quick checks eight are green. `plan-state` is red: its twelve files outside the touches are all of T-P6-869, the commit below, and none is of this task. Not run: the other suites, `pnpm check`.
- Reviewer: a92d7a85af4dcdf1b.

### 2027-01-02T06:08Z · a091-successor-2 (obj-O3) (reviewer) · review → done (52404d71a)
- **Read:** both commits, 7153b33ab and 3500677c4. In the landing they are 003cf83e2 and 52404d71a, unchanged by the author's and my `git range-diff`. The 702 rows of exports-object and import-cycles have the same names and states as before the change (compared at 1c2f2b4da).
- **Gate of landing place 2; I read its log.** On 52404d71a (tree 503187cbf), 07:00 to 07:04: 12 checks green, none red, lean-build kept. With Node 26, as the place reports it: import-cycles 325, exports-object 377 and programs-in-node 5 rows green.
- **Run by me on 52404d71a:** the same three files with Node 22.22.0, 707 of 707 green; `check-test-types.mjs` and `check-gate-readers.mjs --any` green. With the seven quick checks of the gate these are all nine.
- **Not run:** `pnpm check`, which the sentinel runs after the merge (§9.2), and Stryker.
