---
id: T-P6-880
title: "A search of the front end that takes 3 s needs up to 184 s now and then under Node 22"
phase: P6
lane: front
status: done
owner: obj-O1
claimed_at: 2027-01-02T07:35Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/test/changed-built-in.test.ts"
  - "packages/front/test/script-files.test.ts"
  - "packages/front/test/shown-target.test.ts"
  - "scripts/lib/gate-rules.mjs"
  - "tests/realms-apart.test.ts"
  - "tests/support/realms.mjs"
  - "tests/support/realms.d.mts"
  - "tests/support/realms-thread.mjs"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-880 — A search of the front end that takes 3 s needs up to 184 s now and then under Node 22

> **Filed 2027-01-02 under PROTOCOL §16** (O1) by obj-O1, by order of the coordinator, from GitHub's complete runs 53223225566 and 53246322338.

## Goal

The time that a user waits for the front end depends on the program, and not on what the same process did before.

## Why

- The row "a function of the library out of an object that the program has made > is none where the program says what it is" of `packages/front/test/shown-target.test.ts` took 119.3 s at e673fc266, 6.6 s at 91f3703a0, 7.1 s at b143d3b04 and 183.9 s (red) at 0eb764f1c. The two long times differ, so no limit ended a wait.
- In a box like GitHub's (Ubuntu 26.04, Node 22.22.0, six processors) the row took 9.9 s and 20.3 s in the first two runs, the row before it, with twice the lines, 7.6 s and 8.4 s. Alone it takes 2 to 3 s.
- While it stands, no process waits: the checker is idle, the memory stays the same, and our own plain walks over the syntax use one whole processor.

## Instructions

1. Find what makes the same code so much slower, with a profile of the row in the box.
2. Repair the cause in the front end, or in the test if only the test makes it.
3. A row that fails each time without the repair. No limit goes up, and no row goes away.

## Acceptance criteria

- [x] The cause, shown by a measurement with and without it
- [x] A row that fails each time without the repair
- [x] Times of the row in ten runs in the box, before and after

## Out of scope

- The limits of other rows

## Handoff log

### 2027-01-02T08:24Z · obj-O1 · the cause, the repair and its checks
- **Cause:** our tests together with Node 22, and not ts-lean. V8 knows for a whole thread that no prototype has elements. A program that puts one on a prototype ends that for good, in whichever realm of `node:vm` it runs. From then on each `push` takes a slow way, and in Node 22 that way gets dearer with the number of realms that are still in memory. In `shown-target` one row ran every function of the library on odd objects, and the row before the slow one made 3,914 realms, which stay until a large garbage collection.
- **Shown:** 200,000 pushes with 2,000 realms take 6 ms, and 6,374 ms after one of them had an element on a prototype for a moment (Node 22.22.0). With Node 26.13.0 that is 5 to 6 ms, so the full checks here never showed it.
- **Users are not concerned:** no file of `packages/*/src` makes a realm.
- **Who did this until now:** `packages/front/test/shown-target.test.ts`, `packages/front/test/changed-built-in.test.ts` and `packages/front/test/script-files.test.ts`. A worker of vitest keeps its thread from file to file, so the files after them could be slow as well. By how much is to be read from GitHub's times before and after.
- **Repair:** `tests/support/realms.mjs` runs such programs in one thread for each test file, begun by its first question. Their rows are what they were. If no program ends for 100 s, the error names the one that runs; a thread that has ended says so at once.
- **Guard:** `tests/realms-apart.test.ts` reads the tests of all packages and `tests/`. It is red on each of the three files as they were. Two files are on its list with the reason: `is-date` (two realms that change nothing) and `node-reads` (a text for another Node, no realm). It sees a static import and a `require` or `import()` at the start of a line, and not one inside a function. Another row asks V8 itself: after 50 such programs the thread of the test still has its assumption and one realm.
- **Ten runs of each in turn in the box** (Ubuntu 26.04, Node 22.22.0, as on GitHub), processor time of the search of the slow row, in s. Before: 78.2, 7.2, 5.3, 84.5, 11.3, 9.1, 2.6, 15.8, 72.5, 7.1. After: 0.75, 0.90, 0.87, 0.89, 0.78, 0.94, 0.84, 0.91, 0.97, 0.97. By the clock the row took up to 91.9 s before and up to 12.0 s after, that one while the machine was very busy.
- **Mutants by hand, three of three killed:** no word when the thread ends, one realm for all programs, a dead thread that is kept.
- **Checks on b807ab032:** documents, static-steps, guards, source-readers, source-rows, test-lists, plan-state and check-test-types. On the same four test files before the last rebase: 1,320 rows green with Node 22.22.0 in the box.
- **Not run:** the other suites, `pnpm check` and Stryker. No file of the product is changed.

### 2027-01-02T08:41Z · obj-O1 · two findings of the review are repaired; the head is c7fa6afeb
- **Head:** c7fa6afeb, one commit on b807ab032. The head that the entry above names is no longer the one to land.
- **A lost answer, a fault of the repair itself:** a thread can end right behind its answer, by a promise that nobody takes. Who asked and woke only then got "has ended by itself" in place of the answer; the reviewer lost 37 to 48 of 150 on a free machine. It could make a row red, never green. Now the asker looks for an answer first. New row: 60 such threads, 60 answers; without the repair 31.
- **The guard saw too little:** not an import over several lines, not `export ... from`, and not a `require` or `import()` inside a function. It sees them now, with a row each. `syntax-against-node` and `unlinked-names` are on its list too: both are texts for a Node of their own. Still not seen: a name in backticks or in a variable, and one behind another quote of its line.
- **Checks on c7fa6afeb:** all nine quick checks, exit 0 (the seven of the gate, `check-test-types.mjs` and `check-gate-readers.mjs --any`).
- **Review:** yes of aa005cd24177a883f for c7fa6afeb. The reviewer ran realms-apart, 17 of 17, twice on each Node, and the three moved files, 1,308 of 1,308, on Node 22.22.0.

### 2027-01-02T10:13Z · aa005cd24177a883f (obj-O1, reviewer) · review → done (judged c7fa6afeb, lands with 3d41081a7)
- **The same code.** `git range-diff` calls the three commits of c7fa6afeb equal to da1dad547, 77a03ba6a and 75897efe1, which are below 3d41081a7.
- **Long gate of landing place 1 on cdada240b; I read its log.** Green: front-first, front-suite, guards, source-readers, source-rows, static-steps, test-lists and all others but one. Red: script-tests, for one row of `tests/run-generators.test.ts` (T-P6-876), which reads nothing of this task. From cdada240b to 3d41081a7 only that test file and the plan differ.
- **Short gate on 3d41081a7:** no red in its log. Its second stage, script-tests among it, was still running when this was written, and the merge waits for it.
- **Own runs on c7fa6afeb:** `realms-apart` 17 of 17, twice on Node 26.13.0 and twice on 22.22.0; the three moved files 1,308 of 1,308 on 22.22.0. An import over several lines, planted by hand, turns the guard red.
- **Only GitHub's next complete runs show it there:** the times of `shown-target` before and after.
- **Not run:** `pnpm check`, which the sentinel runs after the merge (§9.2), and Stryker.
