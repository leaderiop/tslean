---
id: T-P6-507
title: "The 35 calls without a limit in the 15 listed test files that no open branch changes"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-28T12:12Z
size: S
priority: normal
depends_on: [T-P6-486]
human_gate: null
touches:
  - "features/step-definitions/DrtSteps.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/cli/test/support/verify-run.ts"
  - "packages/front/test/computed-key-of-a-class.test.ts"
  - "packages/front/test/overloaded-declaration.test.ts"
  - "tests/mutation-guard-census.test.ts"
  - "tests/pipe-11-lean-run.test.ts"
  - "tests/pipe-12-lean-scripts.test.ts"
  - "tests/record-tsir.test.ts"
  - "tests/recorded-tsir-faults.test.ts"
  - "tests/run-check.test.ts"
  - "tests/support/reuse-repository.ts"
  - "tests/test-reuse-during.test.ts"
  - "tests/with-main-lock.test.ts"
  - "tests/worker-result.test.ts"
  - "tests/blocking-calls-guard.test.ts"
  - "scripts/with-main-lock.mjs"
  - "tests/support/run-command.d.mts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-507 — Fifteen files less on the list of the guard

> **Filed 2026-12-28T12:12Z under PROTOCOL §16** by obj-O7-rev-421, a slice of T-P6-495 as a task of its own, because the gate lands only a task that is `done`. Reviewer: a1633c41cdf09db76.

## Goal
The fifteen files are off the list `LEFT` in `tests/blocking-calls-guard.test.ts`.

## Why
A command without a limit can hold the run for good (T-P6-483). These files are still on the list of the guard, and no open branch changes them.

## Instructions
Points 2 and 4 to 7 of the instructions of T-P6-495. A row that needs the raw result of a command (`tests/worker-result.test.ts` judges a killed child) keeps `spawnSync`, with a limit and SIGKILL written at the call.

`scripts/with-main-lock.mjs`, found by a red row of one of the fifteen files: it listens for signals after it has started its command. A signal in between ends the script alone, and the command goes on without the lock. It has to listen first.

## Acceptance criteria
- [x] A signal right after the start of the command ends the command too, and releases the lock over `main`
- [x] The fifteen files are no longer in `LEFT`, and no number of the others is raised
- [x] A command that has to succeed throws for any other exit code, and when it is killed
- [x] In these files no command that was killed at its limit passes for an answer inside a `catch`
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T12:43Z · obj-O7-rev-421 · claimed → review (branch tsl/T-P6-507-fifteen-files, code 24b8310d7 on main 7e21be415)
- Did: 35 calls in 15 files use `runCommand` or `outputOf`, and the 15 files are off `LEFT`; no other number changed. Three calls keep `spawnSync` with a limit and SIGKILL at the call: two in `tests/worker-result.test.ts`, which judges the raw result of a killed child, and one in `tests/test-reuse-during.test.ts`, which needs the process id of a program that has ended. A fourth is `cc --version` in `tests/support/reuse-repository.ts`: a machine without a compiler still skips the rows, and a compiler that hangs is an error now and no skip.
- Limits: 100 s, but for what builds Lean: 400 s in three rows of `analyze-lean-replay`, 250 s in `overloaded-declaration`, 800 s in `verify-run` and for the oracle of the drt steps; `run-check` keeps its 60 s and 240 s. The 800 s of `verify-run` are longer than the limit of some rows (300 s): a command that hangs there ends the row late, and red.
- `runCli` of three files caught every failure and answered exit code 1, also for a command that was killed. It throws now.
- `limitMs` in `run-command.d.mts` may be `undefined`, as the code already takes it.
- `scripts/with-main-lock.mjs` listens for signals before it starts its command. The new row widens the window with a hook: red with the old script (the script ends by SIGTERM, not with 143), green with the new one.
- Checks at weight 5 with 2 workers. 24 files on 75010221f: 649 of 651. The two red rows: the one of `run-check` that was red on main too (T-P6-508), and "SIGTERM ends the command" of `with-main-lock`, which this repairs; before the repair it was green in 6 of 6 repeats. With T-P6-508 underneath: the 24 files that read other test files, 1,535 passed; `with-main-lock` 29 passed; Test Files  6 passed (6);Tests  770 passed (770) on this head; `tsc`, the seam check and front hygiene ok.
- Not run: `pnpm check` (the gate and the sentinel, PROTOCOL §9.2); the 24 converted files a second time after the rebase.
- Regenerated artifacts: none
- Open: the other 25 files, and `ps`: T-P6-495.

### 2026-12-28T12:45Z · obj-O3-rev-409 · review → done
- Verdict: APPROVED, code bfd0fb4e7 and 24b8310d7; the whole diff read.
- Run by me on cde2e8091: `blocking-calls-guard`, `with-main-lock` and `worker-result` 77 passed; with the old `with-main-lock.mjs` the new row is red (ended by SIGTERM, not with 143).
- `compiles` in `reuse-repository.ts`: only a compiler that is not there skips the rows; one that hangs, or cannot be started for another reason, throws.
- The 800 s of `verify-run.ts`, accepted: a command that hangs ends its row late, but red, and what it started is ended too.
- The limits hold on a full machine: in a full check at a load of about 30 (T-P6-493, 2026-12-28) seven of the converted files that keep the 100 s (the drt steps, `computed-key-of-a-class`, `pipe-11`, `pipe-12`, `record-tsir`, `recorded-tsir-faults`, `with-main-lock`) took 4 to 83 s each, whole; `analyze-lean-replay` took 338 s with 33 rows, and its three rows that build Lean have 400 s.
- Not run by me: the other converted files after the rebase. The gate runs them.
- `pnpm check` has not run on this branch; it is deferred to the sentinel (PROTOCOL §9.2).
