---
id: T-P6-409
title: "The check script-tests of the gate cost 750 processor seconds for 7 changed lines: cut what its test files repeat, and take from a record what did not change"
phase: P6
lane: process
status: done
owner: obj-O3-375
claimed_at: 2026-12-27T16:43Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/declared-inputs.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/step-record.mjs"
  - "scripts/lib/test-record-trace.c"
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/run-check.mjs"
  - "scripts/test-record.mjs"
  - "tests/declared-inputs.test.ts"
  - "tests/gate.test.ts"
  - "tests/heavy-queue.test.ts"
  - "tests/load-flakes.test.ts"
  - "tests/pipe-12-lean-scripts.test.ts"
  - "tests/run-check-known-failures.test.ts"
  - "tests/run-check.test.ts"
  - "tests/step-record.test.ts"
  - "tests/suite-record.test.ts"
  - "tests/support/compile-cache.ts"
  - "tests/support/reuse-repository.ts"
  - "tests/test-record.test.ts"
  - "tests/test-reuse-changes.test.ts"
  - "tests/test-reuse-commands.test.ts"
  - "tests/test-reuse-during.test.ts"
  - "tests/test-reuse.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-409 — The cost of the script tests

> **Filed 2026-12-27T16:43Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
A change of the scripts pays only for the tests that could answer differently, and each of these does no work twice.

## Why
For the merge 29f15ff60, 7 lines in `scripts/lib/test-reuse.mjs` and one test, `script-tests` ran 18 test files in 398 s. The target for a whole merged change is 1,000 processor seconds.

## Read first
- `scripts/lib/gate-rules.mjs` (`testsNaming`, the row `script-tests`), `scripts/lib/test-reuse.mjs`, `scripts/lib/test-record.mjs` (`readLog`).

## Instructions
1. The processor seconds of each of the 18 files, and why it was picked.
2. Cut what they repeat, without dropping or weakening a test: starting node, compiling the CLI's TypeScript, git, scratch repositories, hashing a program.
3. A file that is picked only by a name does not run when its record shows that nothing it reads changed. No red since 2026-12-24 would have been missed.
4. In a commit of its own, because it ends every record once: a run that removes a file it did not write, outside the repository too, gets no record; nor does one that uses shared memory, semaphores or queues of the system.

## Acceptance criteria
- [x] Before and after per file, in processor seconds, measured the same way, two runs each
- [x] The reds of `main` since 2026-12-24, each with what the new rule does
- [x] Mutants made by hand show that no changed test is weaker
- [x] The commit of item 4 is announced to the coordinator before its merge
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The files of T-P6-404 until it is on `main`: `tests/step-record.test.ts`, `tests/heavy-queue.test.ts`, `vitest.config.ts`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T17:29Z · obj-O3-375 · plan amendment (PROTOCOL §6.3)
- On the coordinator's order after a front suite of 45 min: the log of `scripts/lib/test-reuse.mjs` names what still runs and what is red, and a red file runs again only where that can change the answer. `tests/heavy-queue.test.ts` and `tests/step-record.test.ts` are changed on T-P6-404 only, after its merge.

### 2026-12-27T18:30Z · obj-O3-375 · plan amendment (PROTOCOL §6.3)
- By the orders of the coordinator of today: `tests/test-reuse.test.ts` becomes three files (`-changes`, `-during`), and the test files of the tools that can have no key from the tracer declare what they need (`scripts/lib/declared-inputs.mjs`, its test, and `scripts/test-record.mjs prove`, which checks them).
### 2026-12-27T17:58Z · obj-O3-375 · first slice, ready for review
Three branches, to be merged in this order, each by itself:
1. `tsl/O3-script-tests`: the tests, the rule of the gate, the log of the reuse. Ends no record.
2. `tsl/T-P6-409-after-404`: after T-P6-404. `tests/heavy-queue.test.ts` keeps compiled TypeScript; `tests/step-record.test.ts` gets the row for the kept hash of node.
3. `tsl/T-P6-409-key`: ENDS EVERY RECORD ONCE (`test-record.mjs` and the tracer are in each key). The coordinator chooses the moment.

- What cost most: `stepHash` read the 150 MB of node for each hash; each start of a script compiled the TypeScript of `packages/cli/src/lean` again (0.15 s of 0.2 s); the fake checks of `gate.test.ts` burnt 3.6 s in 28 rows that do not look at the time; each row of `test-reuse.test.ts` made its repository and a whole first run.
- Processor seconds of the 18 files, one at a time, two runs each (user and system):

  | File | Before | After | Why it was picked for 29f15ff60 |
  | --- | --- | --- | --- |
  | test-reuse, with test-reuse-commands | 288, 255 | 167, 179 | the changed test |
  | gate | 130, 131 | 24, 24 | names run-check.mjs and heavy.mjs |
  | step-record | 70, 78 | 21, 20 | names run-check.mjs |
  | generality-proofs-step | 52, 54 | 75, 66, or a record | names run-check.mjs; reads none of it |
  | heavy-queue | 44, 51 | 51, 45 (branch 2: 18 of 32 after its split) | names heavy.mjs |
  | test-record | 41, 47 | 53, 41 | names test-record.mjs |
  | suite-record | 33, 35 | 20, 15 | names heavy.mjs |
  | load-flakes | 26, 25 | 26, 19 | names run-check.mjs |
  | run-check, run-check-known-failures, pipe-12 | 31, 31 | 26, 20 | name run-check.mjs |
  | check-step-10-adapter, front-hygiene, pipe-11, check-dod-table, mutation-equivalents, longest-first-order | 33, 35 | 40, 31, or a record | read the folder, or name run-check.mjs |
  | evaluate-decision.differential | 2, 2 | 3, 2 | the list of known failures |
  | All | 750, 744 | 503, 458 | |
- The whole command of `script-tests` for these files, after a change of one line in `test-reuse.mjs`: 451 and 474 processor seconds; 625 the first time, when it makes the records. The gate measured 900 for the merge.
- The rule: `script-tests` runs `run-check.mjs --tests-only <files>`, so a file whose recorded inputs did not change is reused. Of the 59 red files in the 21 red checks of `main` from 2026-12-24 to b011d9d92: 38 read a changed file, 14 can have no key, one read a changed plan text, 6 were time limits under load, in files that read nothing that changed. None would have been missed. Over the 149 commits that changed scripts/ or tests/, 1,747 of 2,886 picked files would have run.
- TSL_PARTIAL_OK was in the keys of what the gate ran: no record of the gate would have served the sentinel. It is taken out; a row holds it.
- The front suite of 45 min was a red file: `foreign-writes.ts` of T-P6-302 is about cubic in a chain of calls (1,000 functions 14.7 s, on `main` 1.6 s). The log said nothing while the file ran alone twice. Now it names what runs each minute and a red file when it ends; branch 3 drops the second run alone. A red run alone is final when the test file was green alone with the same text and the load stayed at or below the guard of 24; else vitest judges it. At the usual load of this machine that is still most of the time.
- The tracer costs little: scale-sweep 203 and 212 processor seconds with it, 227 and 244 without; lower-panic-fixtures 116 and 77, 75 and 65.
- Branch 3, count: 165 of the 181 files with a key that remove something were traced with the new rule, all green, none loses its key. The other 16 take over 60 s and were not traced. Limits of a cgroup are not seen; every Node reads them.
- Mutants by hand: gate.mjs 5 of 5 killed (process group, times, change while it runs); test-reuse.mjs 19, run-check.mjs 7, step-record.mjs 2, test-record.mjs and the tracer 12, all killed. Dropping the comparison of the key in `lookUp` lives in test-reuse.test.ts and is killed by test-record.test.ts.
- `pnpm check`: left to the sentinel.

### 2026-12-27T18:20Z · obj-O3-rev-409 · review, approved, status done; branch 3 waits
- Branches 1 and 2 land with T-P6-404. Branch 3 is approved too and lands under this task shortly before the daily run of 2026-12-28, by the order of the coordinator, who knows that it ends every record: `tsl/T-P6-409-key-reviewed`.
- The rule of the gate: for each of the 299 tracked files of scripts/ and tests/ as the only change, every name that `script-tests` gives is a test file `--tests-only` knows. A file is reused only by its whole key, as in the full check.
- A red run alone: it is never made green without a green run of vitest over the same files, as before. The other way there is a limit: the load is a mean of one minute, so a short burst below the guard, or changed code that depends on the date (branch 3), can be called red once; the next check asks vitest.
- Added: a row for `test-record.mjs run` and `run-check.mjs --tests-only` when the only red file does not run again. The row of the queue took either way, by the load.
- Repaired in branch 3: a run that read a file outside the repository, replaced it and removed it kept a key, over a state it never saw. 14 other ways of removing or moving were right.
- Branches 1 and 2 end no key of another test file by the shared parts (all 886 compared). Branch 1 ends the records of the 7 check-steps once: `step-record.mjs` is in their hash.
- 446 tests of the five changed files passed over the three branches together. Mutants: 19 of 19 killed, among them the kept hash of node without its times.

### 2026-12-27T19:04Z · obj-O3-rev-409 · review of the split of tests/test-reuse.test.ts, approved
- The 37 blocks of rows (an `it` or `it.each` with its text) of the file before are the 37 of the three files, each with the same text; none is missing and none is new. Each file makes its own small repository, and both new ones are in `SPAWNING_TESTS`.

### 2026-12-28T09:22Z · a091-successor · landed again with landing 3 (255a5a8ef); why `--without c09b3716f --without 1daa8419e`
- The gate could not tell whether these two earlier landings of the task are whole, because later commits changed the same lines. They are, and nothing was taken back.
- `tests/gate.test.ts` and `tests/heavy-queue.test.ts` are not touched by the landing; what differs there is of T-P6-418, 433, 437, 443 and 460, on `main` before it.
- No row of the `test-reuse` files, `gate`, `heavy-queue` or `suite-record` is lost: one moved to `tests/test-reuse-answers.test.ts`, the others are there by name, and six are new. The lines gone with the landing are imports nobody uses and lines that the reviewed commits of T-P6-409, 416 and 444 wrote anew.
