---
id: T-P6-383
title: "The panic sweeps open the same program about 1,300 times: open each fixture once per worker, and trace it once"
phase: P6
lane: front
status: done
owner: obj-O7
claimed_at: 2026-12-27T00:29Z
size: M
priority: normal
depends_on: [T-P6-376]
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/panic-survivors.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/support/kept-checker.ts"
  - "packages/front/test/support/whole-stack.ts"
  - "packages/front/test/lower-panic-fixtures.test.ts"
  - "packages/front/test/front-hygiene.test.ts"
  - "scripts/check-front-hygiene.mjs"
  - "packages/front/test/refused-enum-member-names.test.ts"
  - "packages/front/test/library-container-names.test.ts"
  - "packages/front/test/result-annotated-variant.test.ts"
  - "packages/front/test/sweep-program-reuse.test.ts"
  - "packages/front/test/src-memo-order.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-383 — The panic sweeps open the same program once

> **Filed 2026-12-26 by wf198-impl-T-P6-376**: instruction 3 of T-P6-376 asks whether a sweep repeats work. It does.

## Goal
A faulted run of a sweep starts from a program that is already open, and gives exactly the result it gives today.

## Why
Measured on 2026-12-26 with a log line in `withProject` (the eight stress files of the front end, 617 tests, vitest's default workers, a busy machine): the four `lower-panic` files, `panic-survivors`, `scale-sweep`, `internal-error-sweep` and `catch-panic-not-defect` made about 1,560 extractions.

- 1,317 of them opened a program whose sources and options the same worker had opened before: **492 s** of worker time in opening alone, out of about 1,700 s. A faulted run differs from the unfaulted one only in the read that panics, not in the program.
- The four `lower-panic` files make 86 unfaulted, traced runs of 42 programs, because the picks of a target need the traces of the targets before it and each file runs alone.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)
- `packages/front/src/project.ts` (`withProject`, `withApi`), `packages/front/test/support/lower-panic-sweep.ts` (`run`, `tracedRuns`, `pickedRuns`)

## Instructions
1. First decide whether the checker's state may be shared. A faulted run stops at a read, so it leaves the lazy state of the native checker (types and symbols resolved so far, and their order) other than a fresh one. The sweep judges byte-identical fragments: show on every pick of the sweep that the result on a reused program is the result on a fresh one, `threw`, outcomes, items, externals and the text of the program included.
2. If it is, open a fixture once per worker. If only the parsed sources may be shared and not the checker, share those.
3. The option must not be reachable from the product: an extraction outside the tests opens its own program.
4. Trace each target once per worker, or keep the picks of a shard independent of the traces of another.

## Acceptance criteria
- [x] The comparison of instruction 1 over every pick, with the number of picks, is in the handoff
- [x] The same tests, targets, queries and panic positions run as before (the picks per target, before and after)
- [x] The time of `node scripts/heavy.mjs --kind suite --part stress -- npx vitest run packages/front` before and after
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: when a single pick differs on a reused program, that program is not reused.
- `memoInTests` keeps the coverage of a mutation run honest; a shared program must do the same.

## Out of scope
- Fewer picks, targets or queries.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T00:29Z · obj-O7 · todo → claimed
- `packages/front/test/support/lower-panic-sweep.ts` is held by T-P6-279 (obj-O5) too: that task only adds entries to the list of targets, this one edits the rest. The orchestrator allows both at once.
- Touches: `packages/front/src/tsapi.ts` (`withApi` opens the checker, not `project.ts`), and the three test files of the line under O3 "Found on the way", which walk every read that may panic.

### 2026-12-27T00:57Z · orchestrator · plan amendment (PROTOCOL §6.3)
- `touches` −= `packages/front/test/lower-panic.test.ts`, `packages/front/test/panic-survivors.test.ts`, `packages/front/test/support/lower-panic-sweep.ts` for now, so that the split T-P6-361 can claim: 33 tasks wait for it. The owner goes on working on these files in its own worktree. When T-P6-361 is claimed, it adds the files it really changed back, shared by this decision: the split only renames the paths of the sites, this task changes other lines. Who merges second rebases.

### 2026-12-27T01:26Z · obj-O7 · plan amendment (PROTOCOL §6.3)
- `touches` += `packages/front/test/lower-panic.test.ts`, `packages/front/test/panic-survivors.test.ts`, `packages/front/test/support/lower-panic-sweep.ts`: T-P6-361 is claimed, and the orchestrator's note of 2026-12-27T00:57Z above lets the two tasks share them. The split renames paths of sites, this task changes other lines. Who merges second rebases.
- `touches` −= `packages/front/src/project.ts` and `packages/front/test/internal-error-sweep.test.ts`: not needed (that sweep opens a different program each time).

### 2026-12-27T01:31Z · obj-O7 · claimed → review
- Decision (instruction 1): the state of the checker is not shared, only what the process has parsed. A checker numbers its types in the order it is asked, so its answers can depend on an earlier run. Each run gets a new program, a new checker and new nodes in one process (`invalidateAll` after `clearSourceFileCache`); the types are numbered from the start each time, which a test pins.
- Where: `test/support/kept-checker.ts` keeps one process per worker, for one directory and one mutant. The seam is `startCheckersWith` in `tsapi.ts`: it replaces only the start of the process, so every line of the product runs in every extraction and the coverage of a mutation run needs no bookkeeping. `check-front-hygiene` forbids the name outside the tests.
- Comparison: `PANIC_COMPARE=<file> npx vitest run packages/front/test/lower-panic` runs every pick in both ways: 1,133 picks, 0 differ (`threw`, error, calls, outcomes, items, externals, text of the program). The 82 runs of `refused-enum-member-names` (34), `library-container-names` (11), `result-annotated-variant` (29) and the extractions of `panic-survivors` (8), by a hash of the whole result: 0 differ. No program and no kind of read is left out of the reuse.
- Picks before and after: the list of (target, query, position) of the unchanged tree is the same set, 1,133.
- Other repeated work removed: two tests that read every trace moved from `lower-panic` to `lower-panic-fixtures`, which traces every target for its picks (86 traced runs before, by the task; 64 now); the unfaulted run in the loop condition of `refused-enum-member-names`; the mapping of stacks to source lines where only names are read; the full key at every read after a recurring panic (a stack of 4 frames answers first); the answers of one open checker, asked again for each fault of the trust analysis in `panic-survivors` (4,118 analyses with and without the memory: 0 differ).
- Processor time, user + system, of `npx vitest run --project=stress packages/front`, which is what `heavy.mjs --part stress` runs, both on 3dcb8ac7b: 1,020 s before (load 31), 688 s after (load 27); wall 294 s and 231 s; 616 tests passed in both. Three files this task does not change (`scale-sweep`, `internal-error-sweep`, `catch-panic-not-defect`) take 305 s of each. That was measured once, on the changed tree at load 54, so the rest, about 715 s before and 383 s after, is an estimate.
- Programs: 1,562 opened, each in a process of its own, before; 1,542 opened in 206 processes after.
- Single files, processor time before and after: `panic-survivors` 97.4 and 31.7 s, `library-container-names` 48.5 and 15.9 s, `refused-enum-member-names` 22.3 and 5.0 s, `result-annotated-variant` 18.8 and 8.6 s.
- Tests: `sweep-program-reuse.test.ts` (18). On the rebased tree the 12 changed or neighbouring files → 1,507 passed; `tests/` stress-lane, stryker-lean-skip, mutation-equivalents, vitest-projects, test-tree-purity, test-time-budget, check-plan → 396 passed; typecheck, `check-front-hygiene`, `check-extract-callers`, step 65 → exit 0.
- Mutants: 25 of the guards, 24 fail a test. The one that lives removes the short stack before the full key, which changes the time and no answer. The memory of `panic-survivors` and the early returns of two probes are of the same kind and have no test.
- TSIR and Lean: the product differs only where the process is started, and starts it as before without the seam.
- Not kept: a narrowed run fails on main too (`PANIC_FIXTURES=panic-survivors`, `bothGone`): one line under O5 of OBJECTIVES.md.
- `result-annotated-variant.test.ts` is also held by T-P6-279: four small edits here. T-P6-361 renames sites in three files of this task; it is not merged yet, so who merges second rebases.
- `pnpm check`: left to the sentinel (PROTOCOL §9.2).

### 2026-12-27 · obj-O7-rev-2 · review → done
- The sweeps can still fail, and fail as before. 58 `certain` wraps in 16 files of `packages/front/src`, drawn at random, were removed together in both trees: the four `lower-panic` files fail the same 20 tests with the same 132 messages, 45 of them verdicts of a sweep, at 8 of the lines. Nine more defects by hand, one at a time, against the four other files (a set-aside declaration not refused, the enums it may merge with, an unread binding, unit or import edge in the trust analysis, a swallowed defect, two unguarded reads of `memberSources`, settled records that outlive a set-aside): each is caught in both trees, by the same tests with the same messages.
- No run sees the one before. All 1,133 picks of the unchanged tree, each in a process of its own, against this tree in three other orders (all targets shuffled over two workers, the targets and their picks shuffled over three; the 70 picks of the two packages in a temporary folder shuffled in one worker): 0 differ (`threw`, error, calls, outcomes, items, externals, text of the program). The 70 were compared without their folder's name and the content hash, which includes it.
- The list of (target, query, position, asking line) is the same in both trees, 1,133, in the same order.
- The remembered answers of `panic-survivors` are keyed by the method and the one object asked about, for one loaded project; a call with another number of arguments is not remembered, nor one that throws. The fault is injected above them.
- The hygiene rule: an alias, a re-export, `export *`, a namespace, a dynamic import, a built key and another package are caught. Not caught, for this seam and for `probeNativeReads` alike: a file outside `packages/**`, a unicode escape, and an import of a helper of the tests (`kept-checker.ts`, `lower-panic-sweep.ts`). Nothing does so today; one line under O7 of OBJECTIVES.md.
- Comments only: the header of `tsapi.ts` names the second seam; the two early returns say that they are for speed.
- Processor time was not measured again: the machine was fully busy (load 50 to 105 on 32 processors). The author's figures stand.
- Gate of §9.2 on the rebased tree: `heavy.mjs --parts` exit 3, so the whole suite of `packages/front`: 11,790 passed, 1 failed; the 17 static steps exit 3 (their pass); guards 273, `scale-bound` and `pipeline` 71, the corpus digest 1, tree purity and open unsound programs 38 passed; `record-tsir --check` 401 recordings; `gen-tsir-goldens --check` exit 0.
- The one failure was real: `src-memo-order.test.ts` lists the module-level state of the front end, and the new `checkerStart` was not on the list. It is a test seam like `nativeReadProbe`, undefined in production, and is listed as such now. That file and three changed ones were run again: 79 passed. The rest of the suite was not run a second time, since only that list changed. After the last rebase the static steps, the guards and the tests of the CLI above were run again, with the same results.

### 2026-12-27T11:04Z · obj-O7 · repair after the merge: the test that ran into its 120 s limit
- **Cause:** "a recurring panic recurs at every read of its line …" compared twelve lines one after the other in one test. Each comparison has a run that maps the whole stack of every read (about 27,000), and that run mapped it twice.
- **Change:** `sweep-program-reuse.test.ts` is three files now, with the same comparisons:
  - `recurring-panic-reads.test.ts` (stress): one test for each of the twelve lines, and one that a recurring panic gives another program than a single one. They share the list of the lines; the runs that are compared are not shared.
  - `kept-checker-panic-runs.test.ts` (stress): whole runs in the kept process against runs in their own.
  - `sweep-program-reuse.test.ts` (unit): nodes, type numbers, processes and stacks.
  - `run` of `lower-panic-sweep.ts` asks once for the key of a read, and uses it both for the trace and for the recurring panic.
- **Time, old and new started together at load 98:** the longest test 74.4 s → 16.0 s (its limit stays 120 s), the longest of the twelve 7.4 s (limit 60 s); processor 107.5 s → 90.5 s. No limit was raised. With 6 other test files at load 95 the longest of the twelve took 20.8 s.
- **Planted defects, each turns a test red:** the nodes of the run before stay; the type numbers go on; the key from 4 frames in place of 10; the key without its line; the query from 2 frames in place of 4; the answers kept by the first three frames; a panic that never recurs; one that recurs once.
- **T-P6-393** (in review) edits the first lines of `sweep-program-reuse.test.ts`: a conflict in the imports, both sides stay. `kept-checker-panic-runs.test.ts` has its `TSL_TEST_FRESH` line already.
