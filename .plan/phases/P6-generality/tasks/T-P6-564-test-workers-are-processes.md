---
id: T-P6-564
title: "All test workers of a check are threads of one process and wait for its memory lock: the spawning files get processes"
phase: P6
lane: process
status: done
owner: obj-O3-375
claimed_at: 2026-12-28T20:21Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/drt/test/run.test.ts"
  - "packages/translate/test/scale-translate.test.ts"
  - "packages/translate/test/concatenation-of-many-parts.test.ts"
  - "packages/front/test/specs-wiring.test.ts"
  - "packages/front/test/scale-sweep.test.ts"
  - "tests/support/reuse-repository.ts"
  - "tests/test-reuse.test.ts"
  - "tests/test-record.test.ts"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/test-record.mjs"
  - "vitest.config.ts"
  - "tests/vitest-projects.test.ts"
  - "tests/gates-on-the-repository.test.ts"
  - "scripts/check-steps/README.md"
  - "packages/tsir/test/reported-value.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-564 — Test workers that are processes

> **Filed 2026-12-28T20:21Z under PROTOCOL §16** (O3) by obj-O3-375, on the coordinator's order. main is red mainly for this.

## Goal
A test file takes about as long in a full check as it does alone.

## Why
`packages/cli/test/drt-primitive-unions.test.ts` takes 131 s alone; in four full checks of 2026-12-28 it took 148, 447, 680 and over 900 s. The same commits, so not the code. Proven so far:
- Not the tracer: in these checks every file ran in vitest, whose process has none.
- The file starts 2,520 threads, one after the other (T-P6-565). All workers of vitest are threads of one process too, and starting a thread maps and unmaps memory under a lock of the process. In samples of the running check more of its threads waited for that lock than ran; in the file alone none did.
- The same thread starts, 8 lanes at once: 108 and 77 ms each in one process, 57 and 46 ms in eight.
- Not proven yet when this was filed: that the lock explains the whole factor of 3 to 7.

## Instructions
1. Compare `threads` and `forks` with real files, the same number of workers and `isolate: false`: wall time, processor seconds, memory, and the time of each file.
2. When processes are not worse in total, a whole project of `vitest.config.ts` gets them, never a list of files written by hand. `unit` may stay on threads; the measurement decides.
3. Name what a test could rely on that is not the same in a process: `process.chdir`, `process.exit`, exit listeners, signals, `TZ`, `isMainThread`, the processor time of the process. Look at each use in the test files.
4. Say which records of `test-record` end by the change.

## Acceptance criteria
- [ ] The numbers of instruction 1 are in the handoff, with the load at the time
- [ ] A row holds the pool of each project, and the reason stands beside the setting
- [ ] The files that use what instruction 3 names are green in processes
- [ ] No limit of time is higher than before
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T21:14Z · obj-O3-375 · claimed → review
Branch `tsl/T-P6-564-processes`, head 17d9a7abc, on cce59e58a. Reviewer: a6787355dd8cca3ec.

**Cause, shown.** All workers of vitest were threads of one process. That process grows during a check (4.3 GB after 40 minutes), and each start of a child or a thread in it halts all others for longer. The same 15 files, 8 workers, one run each; "large" is a vitest process with 3 GB more:

| | threads, large | processes, large | threads, small | processes, small |
|---|---|---|---|---|
| drt-primitive-unions | 419 s | 79 s | 128 s | 142 s |
| wall | 441 s | 137 s | 269 s | 194 s |
| processor, of it system | 1,337 s, 793 s | 648 s, 139 s | 877 s, 310 s | 749 s, 190 s |
| memory of the scope | 8.8 GiB | 10.1 GiB | 7.1 GiB | 7.0 GiB |
| red files | 2 | 0 | 0 | 0 |
| load at the end | 51 | 61 | 89 | 95 |

Another set of 34 files, small process: wall 163 and 131 s, processor 354 and 323 s. Limits: the load was not the same, and in the trial the 3 GB lie in vitest's main process, in a check in its workers.

**What changed**
- `vitest.config.ts`: `pool: "forks"` for every project, `unit` too, since the checker of the front end is a child. Row (g) in `tests/vitest-projects.test.ts`. `stryker.config.vitest.mjs` keeps threads.
- A run alone that reaches its limit, or is stopped, ends its whole tree, always answers and is never green (`finished` in `test-record.mjs`). Rows: an endless test alone and under the tracer, a leftover that holds the output.
- `settle` in `test-reuse.mjs` asks for a passed test: vitest reports a file whose worker died as passed, with none.
- `packages/drt/test/run.test.ts`: the row "a value that fast-check cannot draw" was right only for some sizes of the stack. Now the walk of the types is at most 500 deep, and drawing still meets 10,000. As processes, with Node 22.22.0 and with 26.13.0, each 10 of 10 alone and 10 of 10 as a whole file, load 40 to 78; the new head six more times as a whole file, green.
- Same file: the row that plants a failure in fast-check was red whenever another file had loaded drt before in the same worker, with threads too. Its mock is now in the row alone.

**Runs as processes**
- 122 files of all four projects, 6,011 rows, green, 4 workers. Memory: scope 9.7 GiB, largest worker 1.5, the four together 3.5, their children 4.8, vitest itself 0.6. Expected at 8 workers: about 20 GiB of the 40, computed.
- 62 files, those about depth and the changed ones: 3,981 of 3,982 rows green; the red one is the planted failure above, green since.
- The reviewer's 43 files about depth: green but for the two cases of the depth row, repaired since.
- Lists with threads and with processes, sorted and compared: equal. gherkin 15 files and 231 rows, spawning 487 and 7,217, stress 13 and 706, unit 549 and 21,432; together 1,064 and 29,586 (profile ci).
- Not run: `tests/mutation-ledger.test.ts`, `tests/mutation-runner.test.ts` and the other files the profile `ci` leaves out. No whole run: main's check is that run.

**What a test may rely on**
- No test calls `chdir`, `exit`, `on`, `once` or `umask`. `kill` goes to children the test knows. `exitCode` (check-dod-table) is only compared, `TZ` (compare-outputs) is taken back; both now hold for the worker's next files.
- `cpuUsage` in check-plan now measures its own worker and not the neighbours.
- `isMainThread` in `left-threads.ts`, `specs.ts` and `record-tsir.mjs`: true in a worker now, as on the command line.
- The stack is a quarter of a thread's, as on the command line. It was not raised.
- A worker that dies: vitest exits with 1 and names its files, and the ratchet is red.
- A plain `npx vitest run` waits for a program that a test left behind with the worker's output. A check waited before too.

**Records:** all of `test-record` end, since `vitest.config.ts` is in each key.
**What main's full check has to show:** 1,064 files and 29,586 rows, or the list of its own commit; its highest memory against 40 GiB; the time of drt-primitive-unions.

### 2026-12-28T21:44Z · obj-O2 (a6787355dd8cca3ec) · review → done
- **Approved.** The code is that of 17d9a7abc, rebased onto main after gate 2, with two differences:
  - "a row about depth does not depend on the size of the stack" (8c70ad795) is left out. T-P6-448 made the walk of the types in `packages/drt/src/arbitrary.ts` one without calls inside each other, so the row of main is right for any size of the stack. With the changed row the run refused the type for its size and not for its depth. The rows of T-P6-484 are green three times each with 22.23.1 and 26.13.0, and after claims.test.ts in the same worker.
  - One commit of mine: a row of `packages/tsir/test/reported-value.test.ts`, new with gate 2, handed 200,000 arguments to a helper. A process has a quarter of the stack of a thread, so the call overflowed. The value is the same.
- **Faults found in the review and repaired:** a run alone that reached its limit left its worker running; the first repair of that could wait for a leftover program for ever; a file whose worker died could be noted as green in vitest.
- **Seen by me:** a worker that ends by SIGKILL, abort, `execve` or an exit with 0 makes vitest exit with 1, with an entry in the error record, and the ratchet is red, also beside an ordinary failing test. An exit listener ran at the end of a thread no more than it does at SIGTERM.
- **Run by me as processes:** 43 files about depth, signals and environment, 3,037 of 3,039 rows green, the two red ones being the depth row; 59 files that gate 2 brought or changed, 1,543 of 1,544, the red one being the row repaired above, 14 of 14 since; test-record, test-reuse, vitest-projects, gates-on-the-repository and left-threads on the rebased head; tsc 0.
- **Not run by anybody:** the whole suite as processes. Main's full check is that run. It has to show the files and rows of `vitest list` for its commit, and its highest memory against 40 GiB; about 20 GiB at 8 workers is computed, not measured.

### 2026-12-29 · obj-O2 · landed
- In main be8d0de0d, all 33 checks of the joint gate green, so each suite has now run with processes, as runs of their own side by side, and with other work on the machine: cli 1,313 s (76 files, highest memory 13.4 GiB of its limit of 16), translate 1,941 s (400 files, 7.9 GiB), front, whole, 916 s (316 files, 4.5 GiB), script tests 738 s.
- **Still owed by main's full check**: the whole suite in one run; its files and rows against `vitest list`; its highest memory against 40 GiB; the time of the drt-primitive-unions tests.
