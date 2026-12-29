---
id: T-P6-622
title: "Three test files are green when they run alone, and ten ask only for the scripts that they load"
phase: P6
lane: process
status: done
owner: obj-O3-375
claimed_at: 2026-12-29T11:47Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/lib/step-record.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "tests/step-record.test.ts"
  - "tests/declared-inputs.test.ts"
  - "tests/test-reuse.test.ts"
  - "tests/drt-mutation-key.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-622 — Three test files are green when they run alone, and ten ask only for the scripts that they load

> **Filed 2026-12-29T11:47Z under PROTOCOL §16** (O3) by obj-O3-375, on the coordinator's order. Reviewer: a091-successor.

## Goal
No test file runs twice in a check because it is red alone, and none runs because of a script that it never loads.

## Why
- `check-order`, `step-record` and `memory-scope` were red alone and green in vitest in the last two full checks of main (214a9c092, 6234510f5). Each ran twice; `memory-scope` took 162 s before it gave up.
- Ten files declare all of `scripts/` as their input (`TOOLS` in `scripts/lib/declared-inputs.mjs`). On 27 to 29 December they ran again for 4,108 s, 3,359 s of it for scripts that they do not load (T-P6-620).

## Instructions
1. The cause of each red run alone. Where our own code is wrong, the repair is there and not in the test.
2. A file that cannot run alone is named in the list of such files, with its reason.
3. A narrower list for the ten. The run in the spoiled views, which refuses a list that leaves something out, covers each of them.
4. No row goes away, and none compares less.

## Acceptance criteria
- [x] The three files are green alone, or named with a reason
- [x] A row that is red with the old code, for each fault of our own
- [x] Each of the declared files was run in the views with its new list
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T11:47Z · obj-O3-375 · filed and claimed
- Branch `tsl/T-P6-622`.

### 2026-12-29T12:38Z · obj-O3-375 · claimed → review
**Why the three were red alone**
- **`check-order`, `step-record`: a fault of our own code.** A file that runs alone has a date 1,000 days ahead (`test-record-clock.mjs`), and the times of files stay real. `writeRecord` of `scripts/lib/step-record.mjs` measured the age of the files beside it with the clock of the process, so each new record dropped all others. It now takes the time of the file that it has just written, as `suite-record.mjs` does. No result was wrong by it: records were lost. Row: "a new record drops no other one because the clock of the process is not that of the files", red with the old code. The row "records out of date are dropped …" sets its ages by the time of files too.
- **`memory-scope`: the tracer.** It stops every process at each start and each file. `killTree` reads `/proc` for 3,000 processes there and passes its limit of 5 s; it says so. Without the tracer the two rows are green under the other date. The file is now declared with a list (`reads`), runs without the tracer in the views, and has a key for the first time: before, it ran in every check.

**The lists**
- `TOOLS` names three commands and what is loaded by its path; `declaredList` follows the imports of each. 30 scripts of 179 in place of all. In the last 72 hours 64 moves of main changed something on the old list, 32 something on the new one.
- `there` names files that only have to exist, for `declared-inputs.test.ts`.
- `drt-mutation-key` copies the four scripts that run a mutant, found by `codeClosure`, which throws when one is missing, in place of all of `scripts/lib`.

**How the lists were proved:** `node scripts/test-record.mjs run <file>` with an empty record folder. Each of the eleven files ran in both views: all else spoiled, and all else gone. All green, with a key. Then each once more with one needed thing left out (`scripts/run-check.mjs` for load-flakes, `scripts/heavy.mjs` for memory-scope, `lean-toolchain` for the other nine): 11 of 11 red. **Not seen by the views:** a file whose reading changes no answer, as the head of `declared-inputs.mjs` says. `kept-results` and `test-reuse-commands` copy all of `scripts/` into their small repository; what they copy and never load is not on the list.

**Found on the way:** `test-reuse.test.ts` was red once in its view at a load of 69, "collected, not only told to end". The row asked that of the worker, a child of the run, which systemd collects when it can. It now asks it of the run, our own child, and of the worker that it ends. No mistake was planted there, since this is code that ends processes.

**Run after the last change:** check-order, step-record, memory-scope, declared-inputs, load-flakes, test-reuse; a second start reused five of them (check-order has no key: it asks for processes, load, disk and git). The other seven lists ran before the change of `there`, which does not touch them. Types clean. The gate was not run.

### 2026-12-29T13:15Z · a091-successor · review → done
**Did.** Read the whole difference. For 8 of the 11 declared files, noted every tracked file that is opened for reading while the file runs in vitest, and compared that with its list. Ran eight files alone with an empty record folder. Ran the new row of `step-record` with the old code.

**Found.** Nothing to repair.
- Outside the lists are read only: what vitest loads by its settings, which is in the key (T-P6-519), and the `features/` that the settings look through; `pnpm-lock.yaml` in `memory-scope`, which compares one key with itself; and what `cp -r` copies in `kept-results` and `test-reuse-commands`, of which nothing is loaded, since the views are green. So no read was found that the views would miss and that could change an answer.
- "collected" is asked of the right process now: `killTree` only promises that every signal is sent, and Node collects its own child, not a grandchild.
- `drt-mutation-key` finds its four scripts with the function that the keys themselves use, and that throws when one is missing.

**Commands.** `node scripts/test-record.mjs run --records <empty folder> --jobs 2` on check-order, step-record, memory-scope, load-flakes, test-reuse-commands, test-reuse, declared-inputs, drt-mutation-key: 8 of 8 green alone, 390 tests. In vitest the 8 traced files: green. `step-record` with the old script: 1 failed (the new row), 146 passed.

**Not run.** The gate, and `pnpm check` (deferred to the sentinel, §9.2: its box is ticked for that). test-reuse-changes, -during and -modules were not traced and not run by me. No mistake was planted in the row on "collected", as the author planted none: that code ends processes.

**Valid for** 71de688b9.

### 2026-12-29T15:40Z · a091-successor-2 · done, rebased onto 1cb0dcd50 (with T-P6-520, T-P6-600 and T-P6-624)
- **Range-diff:** 2 of 3 commits equal. 581e685fa differs from 917fcb7f8 in one place, the conflict in `tests/test-reuse.test.ts`: the check of T-P6-600 that the worker has ended at once stays, in place of the weaker wait (`await ends(pid)`), and the check of this task that the run itself is collected stands beside it.
- **Commands:** `node scripts/test-record.mjs run --jobs 2` on check-order, step-record, memory-scope, load-flakes, declared-inputs, test-reuse and drt-mutation-key: exit 0, 384 tests.
- **One red run whose cause is not known:** in that run `check-order` was red alone and green in vitest, at a load of about 48, beside another file. Its output is not kept. Alone again, four times: green four times, so it is not the old fault of the clock, which was red each time.
- **Not run:** the gate, and `pnpm check`.

### 2026-12-29T19:04Z · obj-O3 (a091-successor-2) · done → done, a sentence above is wrong
- **"One red run whose cause is not known"** (2026-12-29T15:40Z) was no run. The line "`check-order` was red alone and green in vitest" was the verdict of an earlier check, from before this repair, which the reuse remembers for up to 3 days and repeats without a run. `check-order` has not been red alone since the repair. T-P6-638 ends such a verdict when something changes that the red run read.
- **Compared:** check-order, memory-scope and step-record are red alone in 2 of 2 runs at 1cb0dcd50 and green alone in 2 of 2 at 6f2a2b560.
- **Still not explained:** two older red runs of `memory-scope`. At d7ad5ec5d the row "nothing is left of those with sessions of their own …" ran into its 60 s; at b3f62088c the row "the program of the row above does not outlive it, also when only the shell is ended …", which waits 10 s.
