---
id: T-P6-785
title: "The long front tests open their small programs in one checker, and the longest is two files"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-31T16:14Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/test/changed-built-in.test.ts"
  - "packages/front/test/changed-built-in-table.test.ts"
  - "packages/front/test/changed-built-in-package.test.ts"
  - "packages/front/test/support/changed-built-in-project.ts"
  - "packages/front/test/changed-node-globals.test.ts"
  - "packages/front/test/code-out-of-a-package.test.ts"
  - "packages/front/test/function-through-a-key.test.ts"
  - "packages/front/test/held-early.test.ts"
  - "packages/front/test/imported-files.test.ts"
  - "packages/front/test/members-handed-on.test.ts"
  - "packages/front/test/module-state-package.test.ts"
  - "packages/front/test/node-modules-that-run-code.test.ts"
  - "packages/front/test/script-files.test.ts"
  - "packages/front/test/shown-target.test.ts"
  - "packages/front/test/types-that-lie.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "scripts/lib/gate-rules.mjs"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-785 — The long front tests open their small programs in one checker, and the longest is two files

> **Filed 2026-12-31 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order: `changed-built-in.test.ts` holds up every round whose change touches the front end.

## Goal

No round waits for one long front test while processors are free, and the processor time of all of them together falls.

## Why

`packages/front/test/changed-built-in.test.ts` has 983 rows and took 410 to 768 s in every run of the logs. Each row writes a program of two or three lines and starts a TypeScript process for it, which reads the whole library again: about 0.2 s of processor time for a row, 35 ms of them ours. `shareChecker()` (T-P6-477) keeps one process for such a file, and this file and 15 like it do not call it.

`lower-panic-queries.test.ts` has the shared process. Its 530 faulted runs are each a whole lowering of the fixture (about 1.2 s under load), so only a split helps there.

## Plan

1. `shareChecker()` in the files that write many small programs and start no checker themselves.
2. What is still long is split along its own groups. No row is lost.
3. A split that raises the processor time in all by more than about 10 % is not made.

`packages/front/test/support/lower-panic-sweep.ts` is also in the `touches` of T-P6-312, T-P6-537 and T-P6-779. This task changes only its list of files and the function that divides the rows among them (`SHARDS`, `shardOf`), and no fixture row.

## Acceptance

- [x] Processor seconds in all and the longest part, before and after, measured on one tree with and without the sharing
- [x] The number and the names of the tests are the same before and after
- [x] The answers are the same with a process for each program (`TSL_TEST_FRESH=1`)
- [x] Every list that names a file follows; `gate-readers` green

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T19:16Z · a091-successor-2 · claimed → review
- Did:
  1. `shareChecker()` in twelve front test files that write many small programs, and in both parts of `changed-built-in`. Each program started a TypeScript process of its own, which read the library again.
  2. `changed-built-in.test.ts`, the row "where the checker fails to answer": it took 199 of 356 s of clock. It asked `new Error().stack` at every read, which the runner maps to source positions each time; it now asks `sourceStack()`, which maps each distinct stack once. A place that is read only once was faulted twice in the same way, now once.
  3. The rows about packages are `changed-built-in-package.test.ts`; what both files use is `support/changed-built-in-project.ts`.
  4. The panic sweep: no file traces an `additive` target only to learn what it hands on, since it hands on what it got.
  5. The lists follow: `SPAWNING_TESTS`, and the row of `tempo` in `gate-rules.mjs`.
- Processor seconds, one file at a time, old (main) and new directly after each other, the kept checker counted:

| file | before | after | load |
|---|---|---|---|
| `changed-node-globals` | 150 | 42 | 63, 62 |
| `changed-built-in-table` | 95 | 42 | 59, 58 |
| `held-early` | 85 | 70 | 56, 56 |
| `node-modules-that-run-code` | 85 | 43 | 54, 53 |
| `types-that-lie` | 53 | 42 | 52, 52 |
| `shown-target` | 49 | 37 | 54, 55 |
| `script-files` | 46 | 22 | 53, 54 |
| `members-handed-on` | 30 | 16 | 53, 52 |
| sum | 593 | 314 | |

- From other series, not directly after each other: `changed-built-in` 440 before; after, 70 and 72 for its first part, 69 and 90 for the part about packages, together about 150. `function-through-a-key` 129 before, 63 after. Longest part of `changed-built-in` by the clock: 537 s before; after, 41 and 49 s for the two parts in a quieter hour, 82 to 211 s under load.
- **Figures still missing**, running now: old and new directly after each other for `code-out-of-a-package`, `module-state-package`, `imported-files`, `function-through-a-key` and `changed-built-in`. A file that turns out more than 10 % dearer is taken back in a commit of its own.
- **Not split:** `lower-panic-queries`. Its files share the checker already, and each further file costs 14 s or more to start and to run warm. Five parts took 408 s against 351 s for one file (mean of 3), three parts 412 s against 343 s (mean of 2). It stays one file of 300 to 400 s of processor time.
- Tried and taken back, no gain: `shareChecker()` in `import-cycles`, `exports-object` and `keyed-reads-of-the-project`. Each row of the first two runs a whole `tsc`.
- Acceptance:
  - names and number of the tests: 983 = 854 + 129; all names of the changed files compared by the reviewer, 4392 on both sides
  - each changed file → exit 0. With `TSL_TEST_FRESH=1` (a process for each program) → exit 0: eleven of the twelve and both parts of `changed-built-in`; not `function-through-a-key`, whose run with a process for each program is the one of main
  - `sourceStack()` gives the place that `new Error().stack` gives at all 600 reads of that row (72 places)
  - the reads that the sweep picks for `panic` and for the target after it are byte for byte the same without the trace
  - `lower-panic` (its row on the files of the sweep), `longest-first-order`, `stress-lane`, `vitest-projects`, `gate-table`, `ci-scope` → exit 0; `node scripts/check-gate-readers.mjs --any` → exit 0; `node scripts/check-test-types.mjs` → exit 0 (before the last two rebases)
- **Not run:** whole suites (the gate), `pnpm check` (the sentinel, PROTOCOL §9.2). `changed-built-in-package.test.ts` has no record yet, so `gate-readers` could not judge it; its first run in the gate makes one.
- Tree: 71489b0d3bf2bd5e0fb1eff4ef7ba32e9428393c; base e6369289d
- Baseline-only: no
- Probes: none of the product; no line of a product source is changed
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: 1. My first figures "after" were too low: `time` does not count the shared checker, which is killed at the end with nobody waiting for it. The figures above are counted with a parent that waits for every process, but for the two "before" of `changed-built-in` (440) and `function-through-a-key` (129), which are of `time`: there each program had its own checker, which was waited for or is missing from the figure, so they are not too high. 2. The order asked for parts of about 60 s; the panic sweep does not reach that, by the 10 % rule.
- Open: `values-of-a-package.test.ts` would gain by the same line; T-P6-537 holds it.
- Next: the missing figures go to the coordinator and into this file.

### 2026-12-31T19:17Z · obj-O1 · review → done
- **Approved:** b7b781b20; the code is 48d374e02, and only this file differs between them.
- **Same tests:** I collected every test of the 19 files on 4506ed4cb and on 48d374e02 without running them: 4392 on both, and every full name equally often. `changed-built-in` 983 = 854 + 129.
- **State between rows:** none seen. The twelve files with `shareChecker()` and both parts of `changed-built-in` are green with their tests in shuffled order, seeds 7 and 41, on 11ad44f1f; those files are the same here.
- **A process for each program:** `function-through-a-key` with `TSL_TEST_FRESH=1` on 48d374e02: 565 passed. This was the one file that the entry above names as not run so. The others are the author's.
- **The two changes in a test body:** `sourceStack()` gives the place of `new Error().stack` at all 3790 reads of a run without a fault. The fault that is no longer injected twice was the same fault at the same read.
- **The panic sweep:** by reading. An additive target hands on the set that it got, so the picks after it do not change.
- **`gate-rules.mjs`:** `tempo` is read by `changed-built-in-package` only; the other part does not name it.
- **Not checked by me:** the figures of time. Some are still missing, as the entry above says; by order of the coordinator the landing does not wait for them. Not run: the whole suites and `pnpm check`.

### 2026-12-31T20:06Z · a091-successor-2 · note: the figures that were missing
Processor seconds, main and then the branch directly after each other, one file at a time, every test passed. One run per side; processor time varies by about 20 % with the load.

| file | before | after |
|---|---|---|
| changed-built-in (now two files) | 360.7 | 64.3 + 76.4 |
| changed-node-globals | 150.0 | 41.7 |
| function-through-a-key | 103.2 | 52.3 |
| changed-built-in-table | 95.2 | 42.1 |
| node-modules-that-run-code | 85.0 | 42.7 |
| held-early | 84.9 | 70.4 |
| types-that-lie | 52.7 | 42.3 |
| shown-target | 48.6 | 36.8 |
| script-files | 45.5 | 21.6 |
| members-handed-on | 30.0 | 15.5 |
| code-out-of-a-package | 27.8 | 19.1 |
| module-state-package | 27.2 | 16.0 |
| imported-files | 26.5 | 11.4 |
| sum | 1137.3 | 552.6 |

- No file is dearer, so none is taken back.
- The longest part of changed-built-in took 78 s by the clock at load 41; the whole file took 308 s at load 38.
