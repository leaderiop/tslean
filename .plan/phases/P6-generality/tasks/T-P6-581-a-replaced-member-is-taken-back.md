---
id: T-P6-581
title: "A test helper that replaces a member of a shared object takes it back whole"
phase: P6
lane: process
status: review
owner: obj-O2
claimed_at: 2026-12-28T23:53Z
size: S
priority: critical-path
depends_on: [T-P6-464]
human_gate: null
touches:
  - "packages/translate/test/support/planted.ts"
  - "packages/translate/test/a-defect-refuses-one-declaration.test.ts"
  - "tests/test-reuse-during.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-581 — A replaced member is taken back

> **Filed 2026-12-28T23:53Z under PROTOCOL §16** by obj-O2, on the coordinator's order: main's full check on 9c71f40be was red.

## Goal
No test file changes what a later file of the same worker sees.

## Why
- `packages/translate/test/mutation-emit-translation.test.ts`, "holds every declaration attempted, once, in emit order; reset empties it", was red in the full check and green alone.
- The files of one worker share their modules (`isolate: false`). `plant` of `support/planted.ts` replaces `emissionLog.push` and put it back by assignment. An array inherits `push`, so the log kept a member `push` of its own, and `expect(emissionLog).toEqual([])` counts it: `expected [ , push: [Function push] ] to deeply equal []`.
- It is not a leftover entry: `translate` empties the log when it starts.

## Instructions
1. `plant` deletes the member, with a row that is red before.
2. Look by rule for the same fault in all test files and helpers; repair what is found.

## Acceptance criteria
- [ ] The two files in one worker, the planting one first: red before, green after
- [ ] The new row is red with the old helper
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29 · obj-O2 · claimed → review
- **Head** 2cb4ed2f4 on `tsl/T-P6-581-taken-back`, on main efb0498f9. Three files, all under a test folder.
- **Reproduced** on 9c71f40be, one worker, order of the files given: `a-defect-refuses-one-declaration` then `mutation-emit-translation` is red with the message above; `program.test.ts` (which translates) before it is green, and so is the other order of the first pair. With the repair the first order is green, 30 of 30. A reset before the row would have changed nothing.
- **Rows**: "a plant leaves nothing of itself in the emission log" is red with the old helper (`push` among the keys). `a-defect-refuses-one-declaration`, `mutation-emit-translation`, `a-defect-is-loud`, `front-hygiene` and `test-reuse-during`: 711 of 711. `tsc` 0.
- **The same fault elsewhere**, by a scan of the parsed 1,163 test files and helpers for every assignment to a member of an import or a global, `defineProperty` and `assign`, and by a text search for spies, stubs and fake timers:
  - `tests/test-reuse-during.test.ts` put `process.versions` back without its descriptor, so it was no longer enumerable. Repaired.
  - The switches of the translator (`reference`, `elaboration`, `flatChains`, `usesWalk`, `typeTree`) are all put back in a `finally` or an `afterEach`. Methods of prototypes and of `console` are members of these objects themselves, so an assignment puts them back whole. Each file with a spy, a stub or fake timers has its restore.
  - `sweep-program-reuse.test.ts` replaces a method of its kept process and does not take it back; that process ends with the file (its author, by reading).
- **Rows that read a counter or a log of a module as an absolute value**: `emissionLog` in four files, always after a `translate` that empties it; `defectLog`, which the setup empties after each row. The counters of `tsapi.ts` and `effect.ts` are read as differences.
- **Not found by such a scan**: a helper that gets the shared object as an argument, or changes it through a local name.
- **Why older full checks were green**: `planted.ts` came with T-P6-464 on 2026-12-28 at 15:47. Of the logs kept since then I found one whole run that has both files, 41d47a934, green. A free worker takes the next file, so whether the two files meet on one worker, and in which order, depends on the times of the run. The pool gives files out by the same rule for threads and processes, and both share the modules of a worker. So it is another order; the processes of T-P6-564 change the times, but they are not the cause.
