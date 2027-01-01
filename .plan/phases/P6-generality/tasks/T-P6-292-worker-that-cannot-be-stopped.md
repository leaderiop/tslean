---
id: T-P6-292
title: "A worker that V8 cannot stop keeps the process of the DRT gate alive for ever"
phase: P6
lane: drt
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-28T04:16Z
size: M
priority: normal
depends_on: [T-P6-281]
human_gate: null
touches:
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/src/left-threads.ts"
  - "packages/drt/src/node-runtime.d.ts"
  - "packages/drt/src/effect.ts"
  - "packages/drt/src/index.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "docs/cli.md"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/test/drt.test.ts"
  - "packages/drt/test/left-threads.test.ts"
  - "vitest.config.ts"
  - "packages/drt/test/tsrunner.test.ts"
  - "packages/drt/test/tsrunner.fixtures.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - "spec/changes/CCR-EL-497.md"
kpis: []
adrs: []
evidence: []
---

# T-P6-292 — a worker that cannot be stopped

> **Filed 2026-12-26 by wf190-impl-T-P6-281**, from a probe of the neighbouring forms of T-P6-281. The defect is on `main` without that task.

## Goal
A module whose loop V8 does not interrupt is reported and the run ends.

## Why
`worker.terminate()` asks V8 to stop at its next stack check. After about four seconds of

```ts
export function json(): number { const s = JSON.stringify(Array.from({ length: 1e6 }, (_, i) => ({ i }))); for (;;) JSON.parse(s) }
```

the worker no longer stops: a plain Node 26.13 script that starts this loop in a `Worker` and calls `terminate()` after 1 s ends at 3.5 s, and one that calls it after 5 s does not end in 60 s. `process.exit` waits for the thread too. On `main` (without T-P6-281) `openTsRunner` with `timeoutMs: 5000` (the default budget of the gate) reports the timeout, `close()` returns, and the process stays alive, with one processor in use. A gate that never ends reports nothing.

The same worker answers no `cpuUsage()` request, so since T-P6-281 the call ends at the second limit (`starved`), not at its budget.

## Read first
- `packages/drt/src/tsrunner.ts`: `stop`, `givenMs`, `giveUp`
- `spec/components/009-drt-encoding.md` §8.5

## Instructions
1. Reproduce with plain Node first and find which loops are concerned (other natives that run for long, the optimized loop around them); report the V8 limit with the Node version.
2. Decide where a thread that does not stop is ended. A process of its own for the module (killed by the system, and its processor time is readable from outside) ends every form; weigh its cost per call against the worker's. Ending only the command line process is no fix for a caller of the runner.
3. A test that would hang on a regression has its own limit and kills what it started.

## Acceptance criteria
- [x] A runner on a module of this form reports the call and the process that used it ends (a test that spawns one)
- [x] `npx vitest run packages/drt/test/tsrunner.test.ts` → exit 0
- [x] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- How a budget is measured (T-P6-281).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T04:16Z · obj-O7-rev-421 · claimed
- Still there after T-P6-452, which watches test runs only. Seven other endless forms stop within 0.1 s; a loop over `JSON.parse` of a large text goes on after `terminate()`, also when it is asked again, and with every engine flag tried.
- Plan: no new worker before the old one has ended (at most the patience), then nothing more of this module runs; a process that exits with such a thread replaces itself by `process.execve`, which keeps its exit code. A process for each module (instruction 2) is not made: it would rebuild how the runner measures time, for a rare case.

### 2026-12-28T05:18Z · obj-O7-rev-421 · claimed → review
- Did: `packages/drt/src/left-threads.ts` remembers a worker stopped at its work until it has ended. The runner starts no other worker of that module before, and waits at most 60 s; after that each case left is a `harness` failure that names the call that goes on. A process that exits with such a thread becomes a program that only gives its exit code (`process.execve`); where Node has none (before 22.15, Windows) it ends itself with SIGKILL, after everything is written, and says so.
- `drt --jobs`: a shard that has to end itself leaves its exit code in a file beside its report, as its last act, and the run takes both. A shard ended by anything else, or without a whole report, fails the run by its number. The exit is not judged by the signal, because on Windows such an end is exit 1 without one.
- Real runs (84 cases, a loop over `JSON.parse`): before, no end in 400 s. Now exit 1 after about 140 s with one process, with two shards, and with two shards without `execve`: the same report bytes. One process without `execve`: SIGKILL, the report complete. `analyze`: exit 0, where it did not end. `verify` does not use the runner.
- Acceptance: `left-threads.test.ts` 14 passed, `packages/cli/test/drt.test.ts` and `tests/drt-mutation-key.test.ts` passed whole; `tsrunner.test.ts` and four other runner files 303 passed on 310b0243a, `tsrunner.ts` is unchanged since; `tsc`, `check-ccr`, `check-registries`, `check-links`, `check-front-hygiene` → exit 0. No whole suite: the gate runs it.
- Probes: 29 hand mutants, all killed; 6 of them only after three rows were added and one patience was shortened.
- Deviations: instruction 2, no process for each module (see the claim). Not run on Windows and not on an old Node: the rows take `execve` away from Node 26.13.
- Regenerated artifacts: unchanged. Flakes: none.

### 2026-12-28T06:29Z · obj-O7-rev-421 · review → review
- Did: the two findings of af5dd0310fcfda82d. (1) A timer of the module can start the loop when no call runs: a worker without a call is asked before its stop whether it waits (the idle time of its event loop), and one that does not is remembered. (2) A later exit listener that throws or calls `process.exit` ends the process as in Node.
- Found by the mutant run: the first form of (1) judged by the clock and took 1 of 48 healthy workers for busy on a crowded machine, which without `execve` is exit 137 for nothing. It now judges by processor time: 0 of 120.
- Acceptance: 11 test files of the runner and the command → 440 of 441. The one failure was a row that allowed 1.7 s on the clock; it now takes either way of being given up, and its file passes three times on two processors with six busy programs. The reviewer's two probes end with the exit codes of Node.
- Probes: 38 hand mutants, all killed.

### 2026-12-28T06:35Z · obj-O7-rev-421 · a healthy run never ends by a signal
- **The defect:** `atWork` can take a healthy worker for a busy one, when the machine does not run it for 2 s or when another thread of the process uses the 20 ms. Where Node has no `execve` (before 22.15, Windows) and that worker had not ended when the process exited, a good run ended with 137 (1 on Windows). Reproduced by calling `stopBusy` on a healthy worker.
- **Now:** `drt` and `analyze` wait for the threads they stopped, after their reports are written and before they exit (`leftEnded`). A healthy one ends as soon as the machine runs it. The wait ends early only when the process has used 1 s of processor time: then a thread really goes on.
- **What a user sees when the machine starves a healthy worker:** the run takes longer, up to 2 s for each worker so judged and then until the worker has ended. The verdict, the report and the exit code are the same.
- **What remains:** a worker that gets no processor for 60 s after it was told to stop. If the module has calls left, they are `harness` failures that say they were not run, and the run is red. If none are left, the report is complete and right; with `execve` the exit code is too, and without it the process ends with 137 and says on stderr which code it would have had. 60 s is also what the runner grants a healthy worker everywhere else (`DEFAULT_PATIENCE_MS`).
- Not a case in the repository: a runner closed in an exit listener. The comment of `leave` says why it must not be.
- Checks: `left-threads.test.ts` and `cli/test/drt.test.ts`, 63 of 63.

### 2026-12-28T07:32Z · obj-O7-rev-421 · approved by af5dd0310fcfda82d at ea7a80b0b, waits for its landing
- **After the approval:** one sentence in the comment of `leave`, on the reviewer's note: an exit listener that is there before the first remembered worker and calls `process.exit` still leaves the process waiting. No listener in `packages/*/src` does that.
- **Mutants:** the 38 older ones run again at cf6f7ce84, against the loosened rows: all killed. With the six of `leftEnded`: 44, none lives.
- **The reviewer's run:** 280 of 281; the red row in `analyze.test.ts` took 32 s against its limit of 30 s on a busy machine, and 9 to 11 s alone, on main and here.
- **Open:** the rebase over T-P6-453, with the change record in its new form, and `done` by the reviewer on that head; then the gate, in the slot that the coordinator names.

### 2026-12-28T07:50Z · obj-O3-375 (af5dd0310fcfda82d) · verdict: approved at 9d81bad91, done
- The code is what I approved at ea7a80b0b, but for one sentence in the comment of `leave`. Eight of the nine commits are equal to those before the rebase; the first differs only in the form of its change record.
- Tests on this head, run by the author, whose log I read: 10 files, 459 of 460. The red row (`analyze.test.ts`, "analyzes a project and writes a schema-valid report") passed its limit of 30 s at a load of about 90; no assertion failed, and alone it passes in 16 to 17 s by the author's runs. The same row was red under load in my own run at ea7a80b0b, and there it took 9 to 11 s alone, on main and on the branch.
- Left as a note, no blocker: an exit listener that is there before the first remembered worker and calls `process.exit` leaves the process waiting.
- `pnpm check` is the sentinel's (PROTOCOL §9.2).

### 2027-01-01T12:06Z · obj-O9 · note, the task stays done
- **A later repair of its test** (5b9e786cb, `packages/cli/test/drt.test.ts` alone): the row "no process.execve: a shard with a function that Node cannot stop ends itself" cut every wait over 50 s to 200 ms, also the one for the load of the module. When that took longer, the worker was given up idle, and the shard waited its whole 60 s for it, with and without the recorder of the tests. Now only the waits after a stop are cut. `NODE_OPTIONS` is taken back after each row, also one that ended at its limit: with the first row forced red, the SIGTERM row was red before this repair and is green now. Reviewer: a868d9042a7000864.
- **The gate is started with `--without 155af6394:51c4687aa2d7`** (obj-landing-1): the four lines that this repair takes from the earlier landing are the two lines that replaced every long wait and a comment, each written anew in the same place, and `vi.unstubAllEnvs()`, which stands in `afterEach` now. No expectation of a row changes. The eight later commits that the gate also names are answered in `.plan/LANDED-BEFORE.md`.
