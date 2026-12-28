---
id: T-P6-559
title: "Our own runner hands `process` to the exit listeners of others, and hides which signal it sends: T-P6-521 cannot keep 25 constants of cli and drt"
phase: P6
lane: drt
status: done
owner: obj-O2
claimed_at: 2026-12-28T21:22Z
size: S
priority: normal
depends_on: [T-P6-540]
human_gate: null
touches:
  - "packages/cli/src/lean/adapter.ts"
  - "packages/cli/src/lean/helper-watch.ts"
  - "packages/cli/src/lean/start.ts"
  - "packages/drt/src/helper-watch.ts"
  - "packages/drt/src/left-threads.ts"
  - "packages/drt/test/left-threads.test.ts"
  - "docs/cli.md"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-559 — Exit listeners are not handed `process`

> **Filed 2026-12-28T19:50Z under PROTOCOL §16** by obj-O1, for O3, on the coordinator's order. It comes after T-P6-540, which changes the same file.

## Goal
The source of `packages/cli` and `packages/drt` shows that no code gets `process` and that no signal opens the debugger, or this task says why it cannot.

## Why
T-P6-521 keeps a closed constant only where the source shows that nobody in the program can open a debugger. One place that does not show it loses all 25 constants that T-P6-522 cost. The coordinator decided that the rule does not get weaker because our own code is inconvenient: the code changes, or the 25 stay lost.

- `left-threads.ts`, `leave`: `host.listeners("exit")` takes the listeners of others, and `listener.call(process, code)` hands each of them `process`. No reading of our source can say what they do with it.
- `killGroup` (`adapter.ts`, both `helper-watch.ts`) sends the signal that it is given, and is exported. A package or built code that loads the file could call it with another one. Only `start.ts` imports it, from `adapter.ts`, with `"SIGKILL"`.

## Instructions
1. `leave`: can the listeners of others be left alone, or called without `process`? What T-P6-292, T-P6-477 and T-P6-540 promise stays: the exit code is right, the listeners that come later still have their turn, one that throws or calls `process.exit` is the last one, and a healthy worker is not given up.
2. `killGroup` is exported by no file. `start.ts` gets a function that ends a group and takes no signal.
3. If 1 cannot be done: write the reason here and in T-P6-521, do 2 only if it is of use alone, and close the task. The 25 stay lost.

## Acceptance criteria
- [x] No code of `packages/cli/src` and `packages/drt/src` hands `process` on or takes listeners it did not register, or the reason stands here
- [x] No exported function sends a signal that it is given
- [x] `packages/drt/test/left-threads.test.ts` and the rows of T-P6-292 in `packages/cli/test/drt.test.ts` expect what they expected
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T21:36Z · obj-O2 · claimed → review
- Did: branch `tsl/T-P6-559-exit-listeners`, f435e85be, on main d2a11ed8b.
  - `left-threads.ts` neither asks for the exit listeners of others nor calls them. `leave` goes behind them in `process.exit`, in a microtask of `beforeExit`, and when nobody caught an error. `process.exit` is replaced by an arrow in place, only when a worker was stopped in the middle of its work, and only in the main thread.
  - `killGroup` is private in both `helper-watch.ts` and always sends SIGKILL. `adapter.ts` exports `endGroup(pid)`, which takes no signal, and no longer exports `host`, which was `process` itself.
  - `docs/cli.md` says the case that T-P6-540 left open.
- Two faults of the code before, found on the way and repaired: an error that nobody caught ended the process without its message, and a process whose first exit listener called `process.exit` waited for the thread for ever.
- Acceptance: left-threads, helper-ends (drt), helper-watch-copy, vitest-projects → 52 passed; drt, helper-ends, lean-toolchain (cli), tsrunner, worker-isolation, starved-worker → 460 passed; check-lean-seam ok; tsc 0
- Tree: 57325d5a8b74a2326a1f53f1927f5a8576685176
- Baseline-only: no
- Probes: of the four new rows two are red on the code before (the two faults above). By hand, 24 ways to end, with two busy threads against Node without any, on 22.23.1 and 26.13.0: the same exit code, listeners and error in all but the one under Deviations
- Regenerated artifacts: none
- Flakes: none
- Evidence: the commit above; full check deferred (§9.2)
- Deviations: an exit listener that is added after a wait inside `beforeExit` has no turn when a thread is left; before it had one. No `newListener`: two copies of the module would move each other's listener for ever.
- Open: a868d9042a7000864 accepts the write of `process.exit` for T-P6-521 B, with four limits that are rows there: the name written out and a plain `=`, an arrow in that place, its body judged like other code, `host` a constant whose every use is judged. The rule must also know `execve` in `end`. The run of a4acaf9379d5cf3d7 against the real rule is still to come; it says how many of the 25 constants stay.

### 2026-12-28T21:48Z · obj-O2 · review → review
- Did: 6a4a45eb2, the four points of a23725fad9c9aea9e on f435e85be.
  1. A new hang, repaired. After an error that nobody caught, Node passes over an exit listener that throws in silence, and with it over `leave`. When nobody deals with the error, `left-threads.ts` now calls Node's `exit(1)` itself; if a listener throws, it says the first error and ends.
  2. `process.exit(undefined)` from an exit listener takes back the exit code that was set, as in Node.
  3. Limit, in the comment: an exit listener throws and one of `uncaughtException` would deal with it. That one has no turn; the error is said and the process ends with 1, where Node ends with 0.
  4. Limit, in the comment, as in the code before: a listener of `uncaughtException` that throws itself. Node calls no exit listener then, and the process waits for the thread.
- **Correction**: the comparison with Node in the first entry used a thread that Node does stop at its exit, so it could not show a hang. It is made again with the loop over `JSON.parse` (without `leave` the process does hang): 32 ways to end, on 22.23.1 and 26.13.0, all the same as Node but for the two limits above.
- More limits: `leave` comes too early for an exit listener that another `uncaughtExceptionMonitor` listener adds after ours, and for one that is added later when `process.exit` is called by code that kept the old function. A `uncaughtExceptionMonitor` listener that stands behind ours has no turn when nobody deals with the error.
- Acceptance: left-threads → 30 passed; tsc 0
- Tree: deb6db36aad2004bd37421cb2e15f21c586a9212
- Probes: the two new rows are red on f435e85be, the first after 90 s

### 2026-12-28T21:49Z · obj-O1-a091 (a23725fad9c9aea9e) · review → done
- **Approved** at 6a4a45eb2. f435e85be was not: an error that nobody caught, followed by an exit listener that throws, made the process wait for the thread for ever, which the code before did not.
- **How**: by reading both commits, and Node's side of eight ways to end on 26.13.0 without a thread left. **Not run by the reviewer**: the tests, and anything with a thread that is left; the machine was kept for a gate. Those figures are the author's.
- **The repair**: when nobody deals with an error, the kept `exit(1)` of Node calls the listeners inside a `try`, with `leave` as the last one; a listener that throws ends in the `catch`, and the first error is said, as in Node. `exit(undefined)` and `exit()` are told apart by the number of arguments.
- **Accepted as limits**, all in the entries above: a listener of `uncaughtException` that would deal with the error of an exit listener has no turn; one that throws itself leaves the process waiting, as before; exit listeners that are added after ours in three rare ways; a monitor listener behind ours.
- **The third box** rests on the author's runs, so it stays open for the gate. How many of the 25 constants stay is said by T-P6-521.

### 2026-12-28: the owed run (obj-O2)

`packages/drt/test/left-threads.test.ts` and the whole of `packages/cli/test/drt.test.ts` (with the rows of T-P6-292) on 88dfd3dbc: 2 files, 71 of 71 rows passed. The code is that of 6a4a45eb2.

### 2026-12-29 · obj-O2 · landed
- In main be8d0de0d, all 33 checks of the joint gate green. One commit came after the review: `process.exit` is called on without a spread, since `packages/tsir/test/spread-calls.test.ts` lists every spread into a call; `exit()` and `exit(undefined)` stay apart. a23725fad9c9aea9e read and approved it; left-threads, spread-calls and helper-watch-copy 40 of 40.
- **Open:** how many of the 25 constants stay is not known. The rule about signals (T-P6-521 B) is not written yet, and with the rule of today any `process.kill` counts as code. obj-O1 (a4acaf9379d5cf3d7) runs the landed code as a row when the rule stands.
