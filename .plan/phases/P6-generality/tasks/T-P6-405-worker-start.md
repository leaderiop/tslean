---
id: T-P6-405
title: "The start of a worker of the TypeScript runner costs what a thread costs"
phase: P6
lane: process
status: done
owner: obj-O2
claimed_at: 2026-12-27T14:28Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/compile-cache.ts"
  - "packages/drt/test/compile-cache.test.ts"
  - "packages/drt/test/worker-isolation.test.ts"
  - "docs/cli.md"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/index.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/src/pipeline/oracle-build.ts"
  - "packages/cli/test/drt.test.ts"
  - "packages/drt/test/not-begun.test.ts"
  - "packages/drt/test/tsrunner.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-450
---

# T-P6-405 — The start of a worker costs what a thread costs

> **Filed 2026-12-27 under PROTOCOL §16** by obj-O2, on the coordinator's order, after a finding of T-P6-403.

## Goal
A call that runs alone (`isolation: "per-call"`) starts a worker thread. The start is as cheap as it can be while the next call still sees nothing of the one before.

## Why
`drt-derived-field-names` starts about 1,400 workers, `ts-lean drt --profile pr` 1,240, of which 1,199 are for `volume-quote.ts`. The user waits for them.

## Instructions
1. Say where the time of a start goes, and count the starts of the whole test part, of step 80 and of one full `drt-mutation` run: the ceiling of the saving.
2. Write down what the isolation keeps, each property with a test that fails when it is lost: globals, prototypes, module state, modules of Node, timers, a call that never ends, a call that uses up the memory, a program that is edited between two calls.
3. Then take the cheapest form that keeps all of them.
4. The answers are the same, the outcomes of time limits included: all functions of step 80 and the fixtures, old against new.
5. **Stop rule:** under 5 % of the processor time of the whole test part, the numbers are handed off and nothing is built.

6. **The coordinator's decision of 2026-12-27, above the stop rule:** a call is made exactly as often as it is asked for (200 asked, 200 made, counted from outside), and the workers use Node's compile cache. No thread is started ahead. The docs of `ts-lean drt` say where a case is meant to run again. The code lands with the train that makes the DRT mutation results older anyway.

## Acceptance criteria
- [x] The handoff has the parts of a start, the counts, the ceiling, and the time a user waits for `ts-lean drt --profile pr`, old and new
- [x] `npx vitest run packages/drt/test/worker-isolation.test.ts` → exit 0, with a row for each property
- [x] The reports of step 80 by the old and the new runner are equal
- [x] `pnpm check` exits 0 → deferred to the sentinel (PROTOCOL §9.2)

## Out of scope
- Which modules need a worker for each call (`mutatesCaptures`), and how many cases are run.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T15:06Z · obj-O2 · claimed → review
- **Did: measured, and stopped by the stop rule. No code is on this branch.** The draft is the local branch `tsl/T-P6-405-trial`, commit c4ca54187. It lies far above the rule for step 80 and a full mutation run, so the coordinator should decide on it again (Next).
- Where a start goes, processor milliseconds of the whole process, `volume-quote.ts`, 80 starts each:

  | Part | ms |
  |---|---|
  | A bare thread | 13 |
  | Node loads its type stripper and strips the file again, in each thread | 27 |
  | The import itself, from the compile cache of Node | 5 |
  | **An import as it is today** | **45** |

  The worker loads none of our modules, only the program. A program that imports `effect` costs 266 ms for each start, and 220 with the cache. The 0.08 s in the log of T-P6-403 also held the comparison and the oracle, so it was too much for the start alone.
- How many starts (a temporary line in the runner):

  | Where | Starts | of them one for each call | Processor time of the threads |
  |---|---|---|---|
  | The test files that read `tsrunner.ts`: 105 of 108; three that run Lean were left out | 8,414 | 7,151 | 459 s |
  | Step 80 | 1,240 | 1,199 or more | 37 s |
  | One full `drt-mutation` run, from its report | at least 46,000 | all | not run |

  In the tests: `drt-primitive-unions` 2,520, `tsrunner.property` 1,802, `tsrunner` 1,517, `drt-derived-field-names` 1,401. The number for the mutation run is the cases of the 33 mutants that run `volume-quote.ts`; the starts for confirming and shrinking are not in it.
- **The rule.** The two largest files were measured with the cache alone, old and new, one run each: 107 → 54 s and 155 → 81 s, 0.03 s for each start. For 8,414 starts that is about 270 s. The whole test part is estimated at 7,200 to 10,100 processor seconds: 10,128 s of recorded wall time, and 0.71 s of processor for each such second in ten DRT files; the upper end takes it as 1. **So 2.7 to 3.7 %, under the 5 %.** Both ends are estimates.
- What a user waits for, `ts-lean drt --profile pr` on a busy machine, warm, old and new one after the other, with the cache alone:

  | Pair | Wall | Processor |
  |---|---|---|
  | 1 | 55 → 35 s | 56 → 38 s |
  | 2 | 124 → 59 s | 65 → 42 s |

  With a thread started ahead as well: 42 s against 48 s with the cache alone, one run each, which is inside the noise of this machine.
- **Found: the isolation has a hole today.** A per-call worker is sent every waiting call, and goes on with the next ones until it is stopped. Of 200 calls asked, 756 more were made (`logs/twice.mts`). Their answers are thrown away, so no outcome is wrong by it; but a call that writes a file or asks a server does so several times, and a long call costs its time again. The draft sends one call to each worker: none beyond the 200.
- Acceptance:
  - `ts-lean drt --profile pr`, old and draft: `pr.json` and `divergences.json` are equal byte for byte
  - On the trial branch `npx vitest run` of `tsrunner`, `tsrunner.property`, `starved-worker` and `probe` → exit 0, 197 passed, the rows for time limits, deaths and settles among them
  - **Not done:** `worker-isolation.test.ts`, and the comparison over all fixtures
  - `pnpm check`: not run; nothing but this file changes
- What the isolation keeps. Rows exist for: module state, a call that never ends, timers and what they raise, `process.exit`, removed handlers. **No row exists for:** changed globals and prototypes, changed modules of Node, memory used up, a program edited between two calls, calls made more than once. The draft keeps a new thread for each call, so nothing in it should lose one of these, but no test shows it.
- Baseline-only: not measured. Probes: none. Regenerated artifacts: unchanged. Flakes: none.
- Evidence: `/home/yopu/.local/state/tslean-drafts/worker/` (`forms.mjs`, `bench.mts`, `sum.py`, `logs/`).
- Deviations: `touches` names files that are not changed.
- Next: if the draft is wanted, the parts are independent: one call for each worker (the hole), the cache (nearly all of the gain), the thread started ahead (small, may be left out). The missing rows come first. T-P6-408 changes `TsCall.timeoutMs`, `armTimer` and `send`; the draft touches none of the three.

### 2026-12-27T16:21Z · obj-O2 · in-progress → review
- **Did**, on the coordinator's decision (instruction 6), on fcc25970b:
  - **A call is made once.** `tsrunner.ts` sends a worker the call at the head of the queue and no other, in both isolations. Before, 200 calls asked were 888 to 1,912 made in the rows with a worker for each call. With one worker for all, no row showed an extra call before; the form is the same, so that a timeout declared while the worker goes on cannot make one.
  - A worker that dies between two calls (a timer that ends the process) no longer costs the next call its outcome: that call was not begun, so a fresh worker makes it, and the death is a fault after the call before. Found by the counting rows: 196 made of 200.
  - **The compile cache**, `compile-cache.ts`: `tsl-runner-<random>` in the temporary directory, mode 700, one for each process, never shared between runs. The last runner that closes removes it, or the exit of the process; after a kill it stays for the system to clean, and nothing reads it. No thread is started ahead.
  - `docs/cli.md`: how often a function runs, and where a case runs again on purpose (retry, confirmation, shrinking).
- Rows: `worker-isolation.test.ts` 32, `compile-cache.test.ts` 15. The isolation rows were green on the old runner; only the 7 counting rows were red there. Cache: directory missing, removed, replaced by a file; entries empty, cut, garbage, exchanged, one byte of the program changed; switched off; six runners at once; two processes at once; a program edited with the same length and time.
  - No row for another version of Node: only one is installed. The entries lie in a folder that Node names after its version, and no directory outlives its process.
- Probes, 10 changes by hand, all red in the end: one worker for all calls, every waiting call sent, a stopped worker that lives on, the unbegun call lost, the program kept by its path, the cache not dropped, not removed at the exit, shared by all runs, not written by the first worker, an error when it cannot be made. **"Not written" survived at first:** Node also writes when a worker is taken down. The write is needed for another reason: without it 2 and 5 of 200 short runners left their directory behind, with it 0. The comment says so and a row was added.
- Old against new:
  - Step 80, two alternating pairs: `pr.json` and `divergences.json` byte-equal. Wall 74 → 33 s and 80 → 50 s, processor 83 → 35 s and 58 → 37 s, other runs on the machine.
  - The 157 reports that the 24 test files with a DRT run make: 154 equal without times and temporary names. The other 3: a time limit that differs (800, 820 ms) because `drt-gate.test.ts` makes it ten times a start it measures (`budgetAboveStart`); a clock value; and the call after which a timer's fault surfaces, which the old runner also gave as 0, 1, 4 or 6 in one series.
  - 234 pairs of export and isolation of `tsrunner.fixtures.ts` with a limit of 400 ms, two runs each: 23 differ between two runs of the old runner. Of the others 2 differ from the new one in both runs: `exitThenThrow` (the next call is no longer blamed for the exit) and `workThenChain` (the same four faults, counted after an earlier call).
  - One worker for all calls, a trivial function, 20,000 calls: 0.20 → 0.37 s wall, 0.32 → 0.40 s processor. That is the price of one call at a time.
- The tracer of T-P6-375: `probe` and `tsrunner.property` measured with the old and the new runner. The only new names are `compile-cache.ts` and the `tsconfig.json` look-up beside it; `probe` keeps its key, the other had none before.
- Verified: `tsc -p packages/tsconfig.json --noEmit` → no error; `worker-isolation`, `compile-cache`, `tsrunner`, `tsrunner.property`, `starved-worker`, `probe` → 244 passed. Before the last commit (comment, docs, one row) also `run`, `effect`, `effect-gate`, `error-throws`, `clock-reads`, `replay-target`.
- With T-P6-408 (4fc000a91): merges without conflict, local branch `tsl/T-P6-405-with-408`; 339 of 340 passed there (`run`, `drt-gate`, `vitest-projects` and others). Its three places in `tsrunner.ts` are not changed here.
- **Red on the base, not from here:** `tests/vitest-projects.test.ts` row (d). `packages/cli/test/drt-thrown-constants.test.ts` (T-P6-279) and `packages/drt/test/tag-of-an-encoded-variant.test.ts` (T-P6-352) are not in `SPAWNING_TESTS`.
- `pnpm check`: not run (PROTOCOL §9.2). Baseline-only: as said above. Regenerated artifacts: unchanged. Flakes: none seen.
- `check-plan --touches-diff` compares with main and so names the files of the train; against fcc25970b only files of `touches` and this one change.
- Deviations: the first entry is copied from the branch `tsl/T-P6-405-worker-start`, which is not needed any more. `packages/drt` is an input of every DRT mutation result: land it with the train.
- Next: the reviewer runs the package suite.

### 2026-12-27 · obj-O2-rev-405 · review → in-progress
- Reviewed e1b2c88c2 on fcc25970b. **Changes requested: one defect (F1) and three missing rows.** Patch and rows, both tried: `/home/yopu/.local/state/tslean-drafts/worker-review/` (`f1.patch`, `not-begun.test.ts`, the gate program `program.ts`, `oracle.mjs`, `g.ts`).
- [x] **F1, a call that was never made is given a timeout, and the gate passes.** One worker for all calls: `export function rare(n: number): number { if (n === 5e-323) setTimeout(() => { for (;;) {} }, 0); return 7 }`. The call after it is sent to a worker that no longer reads. `died()` knows that case, `fault()` does not, so the call has `timeout`, nothing is in `faults()`, the retry in a fresh worker agrees, and the verdict is `pass`: 7 of 12 runs, and 6 of 12 on the old runner. With the check of `died()` in `fault()` as well: `fail fault` in 12 of 12. The hole is older than this task; that the call is not made at all is new when calls are queued.
- [x] The row of T-P6-281 in `tsrunner.test.ts`, "a timer that blocks the worker before the next call starts is that call's timeout, as before", states the old answer. The new one: the call returns 1, and the block is one fault after call 0. The text of `TsRunner.faults` says "dies while it is idle"; it must say "or blocks".
- [x] Rows of `not-begun.test.ts` (5). Each kills a change that all rows of `worker-isolation`, `compile-cache` and `tsrunner` let live: the death between two calls is not recorded; a call asked of a running worker sends the head again, so a call is made twice (T-P6-408 asks one by one); `served` is not reset, so a worker is started for ever.
- [x] Comment of `compile-cache.ts`: Node does not compare the content, it compares the length and a CRC-32. A program edited in place to a text with both equal gets the old code (made by hand: answers 1, must be 2). By chance 1 in 4 billion for each such edit, and only within one process: accepted, but the comment must say so.

### 2026-12-27T17:21Z · obj-O2 · in-progress → review
- **Did**, the points of the review and three more holes:
  - F1: `fault()` now has the check for a call that was not begun, for deaths and blocks. The reviewer's gate program: `fail fault` in 12 of 12, with the block and with the exit. The row of T-P6-281 says so.
  - **A call that had begun: a silent pass was possible, and is closed.** An `async` call waits, and a timer of an earlier call blocks the worker: the call got `timeout`, the re-run answered, the gate passed in 12 of 12 runs, on the old runner and on e1b2c88c2. Now `fail fault` in 12 of 12. If something was pending when such a call began, the runner makes it once more in a fresh worker with the same budget: an answer there is the outcome and the block is a fault; no answer is the call's own timeout and no fault. A worker that *ends* there was never silent: the case is a `harness` failure.
  - What the module queued with `setImmediate` runs before the reply of a call, and could take its answer. The reply is now posted first when something is pending, in both isolations.
  - **The gate dropped the runner faults of a re-run** (`run.ts`), so a re-run with an answer and a block passed. They are reported now.
  - **A signal left the cache behind**, found by obj-O7 with `drt.test.ts`, which was not among my tests. `installInterruptCleanup` (`drt`, `verify`, `analyze`) drops it on SIGINT and SIGTERM. A shard of `--jobs`, which its parent kills, has it in its `--out`, which the parent removes. `TMPDIR` is not set for shards: the user's functions would see another one, and files they write there would go. After SIGKILL it stays.
  - The text of a block names the settle bound, not the limit that found it (that of the settle or of the next call), so that a report does not depend on which came first.
  - Before Node 24.6 the budget is the clock on the wall, so a block found on these new ways is `undecided` (a `harness` record), or nothing if the module held nothing.
  - Texts: `compile-cache.ts` (length and CRC-32; until when), `TsRunner.faults`, `docs/cli.md`, EL-COMP-009 §8.3 (CCR-EL-450).
- Limits: a block by an `unref()`ed timer while an `async` call waits stays hidden, because Node does not list such timers. A slow `async` call at the very edge of its budget, beside a harmless pending timer, can be taken for a block: the gate then fails, it does not pass.
- Rows: `not-begun.test.ts` 13 (from the reviewer's 5); two gate rows in `worker-isolation.test.ts`, which fail with `pass` on the code before; two signal rows in `drt.test.ts`.
- Probes: 10 changes to the runner and the gate, all red in the end, the reviewer's three among them. Two survived at first (`served` not reset, no early answer in a shared worker), because the fixtures did not reach the case; they use `setImmediate` now. Both signal repairs taken out together: 3 rows red.
- Verified: `tsc -p packages/tsconfig.json --noEmit` → no error. On the last code 21 test files of `packages/cli` and `packages/drt` → 990 passed. On 3bdcc8dad also `tsrunner.property`, `starved-worker`, `probe`, `run`, `effect`, `effect-gate`, `error-throws`, `clock-reads` → passed, and row (d) of `vitest-projects` red as on the base. Step 80 with one and with four processes: `pr.json` and `divergences.json` byte-equal to the old runner's. The three spec checks → exit 0.
- `pnpm check`: not run (PROTOCOL §9.2). The comparison over all fixtures of the entry above was not repeated.
- With T-P6-408: obj-O7 tried 3bdcc8dad with 560a0de14 (514 passed; red: the signal row that is repaired here, and row (d)) and repeats it on the last code. Both take the same revision numbers of the spec: the second to merge takes the next.

### 2026-12-27 · obj-O2-rev-405 · review of df4a52e34..1c41cd766: approved
- The gate, 12 runs each: a timer that blocks or ends the worker before the next call, and one that blocks while an async case waits (`setTimeout`, `setInterval`, a promise that was left) → `fail fault` in all. An exit while an async case waits → `fail`, a fault or a `harness` record. A harmless timer → `pass`. A function that hangs once and then answers → `fail fault`; one that then answers wrongly → `fault` and the value.
- Added: 4 rows in `not-begun.test.ts` for how often a call that never ends is made (2 beside a timer, else 1), and the two limits in `docs/cli.md`. 14 changes by hand: 9 killed at first, 4 by the new rows, 1 by a row of `tsrunner.test.ts`.
- Signals: 32 runs of three runners with SIGINT or SIGTERM, 16 of them sent twice: ended by the signal within 0.2 s, only the own directory removed.
- Left as it is: a program that closes the runner's own port while it holds a timer is called twice before it is `died`; the phase `settlePhase(id)` counts as "not begun". It fails, it never passes.
- 7 files of the runner → 259 passed on 1c41cd766; `tsc` → no error. Not run: the joint trial, step 80, the package suite (the train's gate).

### 2026-12-27T20:30Z · obj-O7-rev-408 · review → done, merged with T-P6-408
- The approval is that of obj-O2-rev-405 above. This entry is the train: T-P6-405 and T-P6-408 rebased onto main after T-P6-402 and T-P6-404, with the rows of the review (aaa130651). No conflict; EL-COMP-009 1.42, spec/README 1.441.
- T-P6-408 changes the ledger of the worker on top of this task: `left` is what a call leaves, `before` what was there when an async call began, `total` what it was given; the phase `settlePhase(id)` counts as begun. All rows of `not-begun`, `worker-isolation` and `compile-cache` stand.
- The gate of §9.2 for both: in the entry of T-P6-408.
