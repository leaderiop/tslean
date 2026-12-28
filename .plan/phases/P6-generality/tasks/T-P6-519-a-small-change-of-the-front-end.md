---
id: T-P6-519
title: "One comment line in the front end costs a full check 6,176 processor seconds and 689 s"
phase: P6
lane: process
status: done
owner: obj-O3-rev-409
claimed_at: 2026-12-28T15:11Z
size: M
priority: critical-path
depends_on: [T-P6-493]
human_gate: null
touches:
  - "scripts/lib/declared-inputs.mjs"
  - "scripts/lib/test-record.mjs"
  - "packages/cli/test/library-takes-no-part.test.ts"
  - "packages/cli/test/library-takes-no-part-cli.test.ts"
  - "packages/cli/test/support/forging-library.ts"
  - "packages/front/test/scale-sweep.test.ts"
  - "tests/declared-inputs.test.ts"
  - "tests/memory-scope.test.ts"
  - "tests/test-record.test.ts"
  - "tests/test-reuse-modules.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-519 — One comment line in the front end costs a full check 6,176 processor seconds and 689 s

> **Filed 2026-12-28T14:34Z under PROTOCOL §16** (O3) by obj-O3-rev-409, on the coordinator's order. It takes over the two criteria of time that T-P6-493 leaves open. **For obj-O3-rev-409, after the landing of T-P6-493.**

## Goal
A full check after a small change of the front end takes clearly fewer processor seconds, and less time; one in which nothing changed takes less than 60 s. No check looks at less than before. Processor seconds count for more than wall time.

## Why
Measured on 5b6e18581 (T-P6-493 with T-P6-506 and T-P6-499), profile `ci`, 2026-12-28 15:19 to 15:32 local, green both times, no other run of ours on the machine; other users had some:

| | nothing changed | one comment line at the end of `packages/front/src/lower/expr/call.ts` |
| --- | --- | --- |
| wall time | 102 s, 20 s of it in the queue | 689 s, 21 s of it in the queue |
| processor seconds of the check (`/usr/bin/time`) | 248 | 6,176 |
| test files reused, alone, in vitest | 1,027, 2, 13 | 648, 383, 11 |
| steps reused | 8 | 2 |
| longest steps | vitest 49 s, extraction-dashboard 9 s, 76-lake-proofs 8 s | vitest 572 s, 89-generality-proofs 81 s, 71-census-freshness 60 s, 88-census-generality-fresh 60 s, 81-lean-scenarios 57 s |

- The 470 s of T-P6-493 came from another change: 182 files ran alone there, 1,140 s added up; here 383, 4,266 s added up. The two numbers cannot be compared.
- The check used about 9 of 32 processors in the mean. `run-check.mjs` gives the reuse the number of vitest workers, 8 here. It starts the longest files first already.
- Longest files: library-takes-no-part 413 s, verdict 241 s, scale-sweep 195 s, unsound-programs 161 s, analyze-lean-replay 156 s. The first is a floor for the phase.
- Of the 383 files, 283 are of `packages/front` (1,723 s) and 32 of `packages/cli` (1,635 s).
- **Imports** (counted by a6787355dd8cca3ec with `loadedBy` of `scripts/lib/module-loads.mjs`, no run): 346 of 1,032 test files reach `call.ts` at 0bd574d90, and 336 of 1,033 with T-P6-371 at b742eb281; of `packages/front` 283 and 274. So the end of the cycle changes almost nothing here. It is a lower bound: 354 of the other files (364 after) name a module only when they run, or start a program of their own. The two bases differ a little.

## Study of the files concerned (2026-12-28, from the records and the sources, no run)
Seconds are elapsed seconds of each file in the run of 689 s, 4,266 s in all. The records hold no processor seconds.

- **For nothing, about 630 s.** `staticImports` of `scripts/lib/test-record.mjs` counts `import("x")` as an input also when the run never loads it. `packages/cli/src/pipeline/extract.ts` loads the front end only when it extracts (T-P6-370). 33 files, 1,555 s, reach `call.ts` by that import alone; most of them do extract. `verdict` (241 s) never does. `library-takes-no-part` (413 s) does in one row, which starts `verify --project`; without that row about 390 s would not run (the time of the row is a guess).
- **By the result, up to about 1,300 s:** T-P6-520.
- **The front end's own 283 files, 1,723 s: not done**, on the coordinator's decision. Sorted by a search of the text, not by reading each:

  | | files | seconds |
  | --- | --- | --- |
  | only compare what an extraction gives | 141 | 429 |
  | import inner parts of the front end | 104 | 493 |
  | see more than its output | 38 | 802 |

  Only the first group could keep a record by its results. Its programs have to be extracted again in any case, so what goes is mostly the start of a process (the 30 quickest files take 1.9 s each): 200 to 270 s at most.
- The third group tests the lowering itself and must run. Point 2 below looks at what its files do twice.

## Study of the longest files of the front end (2026-12-28)
Rows from the log of an earlier check, counts from one probe of 24 s. Scaled to the 590 s of scale-sweep and the four lower-panic files, about 25 s are the same work done twice.

- **lower-panic, 395 s:** 1,340 runs with one planted fault each (`panic` 585, `panic-classes` 234, the others 521), and 103 for the collection of classes. Each lowers its small project again; the parsed files are shared already. Twice: the runs without a fault, about 14 s (41 of them take 16 s, `lower-panic-fixtures` needs all, the other three make some again), and 6 of the 103, 1 to 2 s. That the lines of `panic-classes` are swept again on later targets is on purpose (T-P6-102).
- **scale-sweep, 195 s:** the chain of 5,000 functions is extracted twice, in its own row and as the quarter of the row with 20,000, about 7 s. The three rows with 20,000 declarations are 71 % of the file and need their size. A row measures again when its quotient is over the bound; no log says when.
- **The lever is the cost of one extraction:** T-P6-485. The sweep stays complete; fewer runs are no goal.

## Instructions
0. **First step: the lazy import.** From obj-O3-375, for the design with T-P6-479: only the use in `measureFile` gets the narrower rule, `sharedBy` and the lists of `declared-inputs.mjs` need all imports as today; one row more, that a lazily imported module which comes from the shared cache is on the list and a change of it makes the test run again; the comparison runs on top of that of T-P6-479, which must find no lost input. T-P6-479 does not wait for this step.
   An `import()` counts as an input only when the traced run opened its target. The reason stands in the code: whether the import happens is decided by code and data that are inputs themselves, so a run with the same inputs does not load it either. Rows: an import that only a child process loads; one that one row of a file loads and the others do not; one whose target does not exist; a change of the file that decides. `prove` runs once over all files that lose an input by it. It ends all records, so it lands together with T-P6-479 if that keeps to one such end; to be agreed with af5dd0310fcfda82d. The row of `library-takes-no-part` with `verify --project` goes to a file of its own.
1. **The processors.** Measure first which limit holds: 8 files at a time, memory, the queue, or long files at the end. Then a number of files that follows idle processor and memory in place of the fixed 8, the longest first.
2. **The floor.** For each of the five longest files: look first at what it does twice or more, also what another file does too. A file is split only after that.
3. **The files concerned.** How many of the 383 files does the change really concern, and which import brings in the others? Count from the records and the imports, without a run. T-P6-371 (the cycle of 19 files) does not lower the number much, see above: look for what does.
4. **The steps.** What keeps 71, 81, 88 and 89 from reuse for such a change?
5. A repair that saves processor seconds comes before one that only saves time.

## Acceptance criteria
The timed criteria, the larger number of files, what waits for T-P6-371, and two of the five longest files are in T-P6-526, on the coordinator's order.
- [x] The repeat that the study found in scale-sweep is gone, with the same rows and the same checks; it says when a row measured again
- [x] A lazy import that the run does not load is no input: the four rows above, and `prove` is green for every file that lost an input
- [x] The limit that held at 9 of 32 processors is named with its measurement
- [x] For `library-takes-no-part`, `verdict` and `scale-sweep`, three of the five longest files: what was done for nothing or more than once, and what became of it
- [x] For 71, 81, 88 and 89: the input that ends the reuse, and whether the step needs it
- [x] The number of tests is not smaller than before, and no declared input is a guess

## Out of scope
- The import cycle itself: T-P6-371
- Records that count by their results: T-P6-520
- Records by results for the front end's own tests: see the study

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T15:58Z · obj-O3-rev-409 · the lazy import, the floor, and the number of files; for review by obj-O3-375

**The lazy import.** `staticImports` follows an `import("x")` only to a file that the run opened; `readLog` gives these as `opened`. That a file is asked about is no sign: Vite looks up the target of each `import()` it translates, loaded or not. In a run of `verdict.test.ts`, `packages/front/src/index.ts` was asked about and never opened, so with "is on the list" nothing would have been gained. Without `opened` every import is followed, as before.
- Rows: the rule alone; and, with real runs, an import that did not happen, one that only one test of a file makes, one in a child process, one whose target is not there and comes later, and a change of the file that decides. With the old rule the second is red.
- `measure` over the 42 files without a declared list that can reach something by an `import()`: green. **12 files lost an input,** 111 to 115 paths each: `library-takes-no-part`, `verdict`, `drt`, `drt-tag-of-an-encoded-variant`, `drt-nothing-compared`, `cast-assumption-report`, `counted-assumption-owner`, `function-input-register`, `schema-domain-report`, `string-or-date-union` of `packages/cli`, `assumption-lint` of `packages/front`, `tests/id-grammar-callers`. None of them has `lower/expr/call.ts` on its list any more.
- `prove`: 34 of 34 the same with everything else spoiled, the 12 among them. The other 8 have no key here, because the Lean build of the worktree was older than its sources; they load the front end and lost no input, so they were not run again.

**The floor.** The one row of `library-takes-no-part` that starts from TypeScript is `library-takes-no-part-cli.test.ts`; 20 tests before and after. Of the five longest files, `library-takes-no-part` and `verdict` do not run any more after such a change.

**The limit at 9 of 32 processors** is the number of files, 8 at a time: 4,266 s over 8 is 534 s, and the phase took 572 s. Not the memory (at most 23.6 of 40 GiB) and not the longest file (413 s). `scripts/lib/room-for-more.mjs`: a run always has its number and takes more, up to twice as many, while the share that the queue wants idle stays idle, its own memory holds all of them at their recorded peaks, and the machine keeps what a suite needs to start. **Not measured yet**: neither the time, nor whether more files beside each other cost more processor seconds.

**Steps 71, 81, 88 and 89:** each declares the sources of the front end, and each extracts with it, so the input is a true one. 71 and 88 compare what the extraction gives: nothing to win by the declaration. 81 and 89 use the emitted Lean; whether they can count by that text is a question for after T-P6-520.

**Found beside it:** `tests/memory-scope.test.ts` read the output of a run at `exit`, when its last lines can still be in the pipe. Red once under load, with the right exit code; it waits for `close` now.

**Open:** the two timed checks; point 3 after T-P6-371; the join with T-P6-479, where `measure` has to hand on `opened: log.opened`.

### 2026-12-28T17:40Z · obj-O3-rev-409 · split on the coordinator's order; what lands here
- **Lands:** the lazy import, the row of `library-takes-no-part` in a file of its own, the chain of `scale-sweep` extracted once, the end of a run in `memory-scope.test.ts`, and the setup files below.
- **Goes to T-P6-526:** `scripts/lib/room-for-more.mjs` and all that the entry above says of a number of files above 8. A run keeps its fixed number here.
- **The setup files** (found by obj-O3-375): since T-P6-464 vitest loads `no-defects.ts` before each test file, and no declared list named it. A test file with a list written by hand was red in its view and had no record, so it ran twice there and once more in vitest at each check. `declaredList` now takes `setupFiles` from the settings of the run, with what they import. Row: such a file has a key, and a change of what its setup imports makes it run. Measured here: `load-flakes` and `test-record` have a key again; the other files were not measured.
- **Not timed.** How much a check saves is for T-P6-526. From the records: 12 files lost an input, among them `library-takes-no-part` and `verdict`, 654 of the 4,266 s that ran after the one comment line.

### 2026-12-28T19:03Z · obj-O3-rev-409 · review → done
- **Approved by af5dd0310fcfda82d:** the first eight commits, the resolved conflict with T-P6-469 in `library-takes-no-part.test.ts`, and the commit after it. All nine are equal by range-diff after the last rebase. After T-P6-532 eight of them remain, all equal: the ninth, the end of a run in `memory-scope.test.ts`, is left out, because T-P6-532 repaired the same helper with `whenRead`, which also ends when a leftover process holds the pipe.
- **After T-P6-469:** the two lines that the forging library puts in the place of ours are made from values of the types `IntrospectedTheorem` and `IntrospectedKernel`. A new required field does not compile until they have it; an optional one is not caught.
- **Each forged line, red when the library is let in** (a patch that is not committed: `LeanToolchain.inspect` imports the library and sets `LEAN_PATH`):
  - `TSL_THEOREM`: `P.fermat : False` is reported in place of `P.t`.
  - `TSL_KERNEL`: `ok: true, checked: 7` for a theorem that the kernel rejects. Shown with only the program of `introspect` open; with all of them open the row stops one line earlier.
  - From the command line: the report has `P.fermat` as PROVEN. The row goes red first at its exit code, because the audit objects to the names of the imported library; for the trial that line was taken out.
  - "A program named lean" is not part of this: it guards against another way in.
- **Runs:** `library-takes-no-part` and `-cli` 20/20, `scale-sweep` with the limits of T-P6-535 32/32; then the forged rows once more on the final text.
- **`check-gate-readers` proves nothing on this head yet:** none of the 1,057 files has a record that counts here. The gate asks again after its suites.
- **After the landing** every test record ends once, because the code that makes the lists has changed.
- **Not here:** the timed criteria and the larger number of files, T-P6-526; the join with T-P6-479, which moves over this.
