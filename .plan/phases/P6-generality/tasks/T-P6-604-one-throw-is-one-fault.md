---
id: T-P6-604
title: "A runner fault belongs to the function of its call, once, on every Node we allow; where nobody knows whose it is, no function of the module is judged"
phase: P6
lane: drt
status: done
owner: obj-O2
claimed_at: 2026-12-29T05:17Z
size: M
priority: critical-path
depends_on: [T-P6-598]
human_gate: null
touches:
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/tsrunner.test.ts"
  - "docs/cli.md"
  - "packages/cli/test/drt-gate.test.ts"
  - "packages/cli/test/fixtures/analyze-faults/drt/ticks.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/one-throw.test.ts"
  - "packages/drt/test/probe.test.ts"
  - "packages/drt/test/run.test.ts"
  - "packages/drt/test/starved-worker.test.ts"
  - "spec/changes/CCR-EL-604.md"
  - "spec/components/009-drt-encoding.md"
  - "vitest.config.ts"
  - "packages/drt/test/not-begun.test.ts"
  - "packages/drt/test/stopped-worker.test.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-604
---

# T-P6-604 — One throw is one fault

> **Filed 2026-12-29T04:56Z under PROTOCOL §16** (O1) by obj-O2, on the coordinator's order, from the review entry of T-P6-598: 20 rows of `tsrunner.test.ts` are red on this machine's Node 22.23.1, and green on GitHub with 22.22.0.

## Goal
`TsRunner.faults()` lists a throw that belongs to no call once, on every Node that `package.json` allows, and two different throws are never made one. Each fault is reported at the function whose call it comes from. Where the worker cannot tell, no function of that module counts as agreeing.

## Why
**The cause is the build, not the version.** A plain worker, without ts-lean, that throws in a timer gets `uncaughtException` twice:

| Node | one throw in a worker is reported |
| --- | --- |
| official 22.12.0, 22.22.0, .1, .2, .3, 22.23.0, 22.23.1, 22.24.0; 26.13.0 | once |
| Fedora's package 22.23.1 (`nodejs22-22.23.1-2.fc44`) | twice |
| official 22.12.0, 22.22.0, 22.24.0 with `--no-node-snapshot` | twice |
| official 26.13.0 with `--no-node-snapshot` | once |

Fedora builds Node without the start-up snapshot (`node_use_node_snapshot: false`). Then `NewIsolate` in `src/api/environment.cc` of 22.23.1 calls `SetIsolateUpForNode`, which adds the listener for uncaught errors, and the worker (`src/node_worker.cc:190`) calls it again. With a snapshot the first call leaves the listener out. The worker of 26.13.0 no longer makes the second call.

- Every uncaught throw in a worker is doubled: of a timer, an immediate, an interval, `nextTick`, a microtask, a message, a file request. Its code runs once. A rejection is reported once, and so is a throw in the main thread.
- Both reports carry the same thrown value. Two timers that throw the same object give that value too (4 reports for 2 throws), so the value alone does not tell one throw from two.

**What a user sees (read in the code, not yet run):** no wrong verdict. A module with a fault fails the gate with one fault or with two, and both reports have the same place among the replies. But the fault's number of occurrences is doubled, the lists of `analyze` and of a replay name it twice, and a worker reports 64 faults at most (`MAX_FAULTS`): with each counted twice, the faults after the 32nd are missing. Those of another function of the module may be among them; the run has failed by then.

**It does change a verdict (run on 2026-12-29).** A module whose top level has a `setInterval` that throws: `g` is REFUTED, and `h`, which ran after the 64th fault, is TESTED with 2,000 cases, though its answers may come from the same fault. And a fault of `f` that surfaces while `g` runs stands at `g`. The coordinator, 2026-12-29: critical-path; where the worker drops anything, no function that ran after it may count as "agree", it is "not judged" with the reason; a late fault is blamed on the right one, in both orders of declaration.

## Instructions
1. Run what the paragraph above only reads: a module with faults through `drt` and a replay, on both kinds of build. If a verdict can be wrong, the task becomes critical-path; tell the coordinator.
2. The second report of the same throw is dropped, by something that tells it from a second throw of the same object. The limit of 64 counts throws.
3. A test provokes the doubled report on the pinned Node with `--no-node-snapshot`, so that GitHub sees it.
4. The other test files that are red on Fedora's 22.23.1, from one run of the drt and cli tests: list them here with the cause.

## Acceptance criteria
- [x] `tsrunner.test.ts` is green on Fedora's 22.23.1, on the pinned Node with and without `--no-node-snapshot`, and on Node 26
- [x] Rows: one throw is one fault for a timer, `nextTick` and a microtask; two timers that throw the same object are two; two throws with the same text are two; each red without its rule
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

- [x] Rows: a late fault of `f` during the calls of `g`, in both orders of declaration; more than 64 faults of `f` and one of `g`; a fault of no known call leaves `g` not judged, with the reason, in `drt` and in what `verify` and `report` read; each red without its rule
- [x] The report of the corpus is the same bytes, and its time grows by less than 5 %, on Node 26 and on the pinned one

## Out of scope
- A module that adds its own listener for `uncaughtException`: Node calls that twice too, and it is not ours to change.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T07:15Z · obj-O2 · claimed → review
- Did: branch `tsl/T-P6-604-one-throw`, c35054932, daa3d7379, 26d9d1e4d on e1902bfbd (T-P6-598). The same three commits on the joined gate E are `tsl/O2-F5` (5b1c46f1e); no line lost by the join. (1) A throw that Node 22 without a start-up snapshot reports twice in a worker is one fault. (2) A fault belongs to the function whose call made it, also when it comes while another function runs (`AsyncLocalStorage`). A fault of no known call leaves no function of the module judged, with the reason. (3) The limits are per call, and what a limit drops makes the function "not judged", never "agree". (4) The import begins from a message of a `MessageChannel`: the trial throw made Node finish its queue of immediates, so a module's own ran after the first call.
- What was wrong before: with 100 faults of `f` (40 on Fedora) a real fault of `g` was lost and `g` was "agree". With a `setInterval` at the top level of the module `g` was refuted for the module's fault and `h` had 2,000 false cases. Functions that the translator accepts cannot leave such a fault; other code of the module can.
- Acceptance: six drt test files on Fedora's 22.23.1, 22.22.0, 22.22.0 with `--no-node-snapshot` 279 of 279 each, Node 26 278 and one skipped (it is for Node 22). The rows of the task are in `one-throw.test.ts` and `tsrunner.test.ts`. The corpus (`drt --profile pr`, one job) writes the same bytes before and after in every pair. Its cost on 22.22.0: 2.6 % less processor time (four pairs). On Node 26, last commit, 16 pairs at a load of 55 to 80: about 4 % more processor time, seen in each round (3.9, 4.0 and 4.9 %), so under the 5 % but not by much; 1.6 % more instructions. The wall time is not settled: 5.8 % more over 12 of these pairs, with a standard error of about 2 points. An earlier round of four on daa3d7379 gave 0.3 % processor time and 4.8 % less wall time. If the 5 % is meant for wall time, it needs a quiet machine. `pnpm check` is left to the sentinel (§9.2).
- Tree: clean
- Baseline-only: none
- Probes: 21 mistakes, each red: 6 for the doubled throw, 11 for whose fault, 4 for the option on Node 22.
- Regenerated artifacts: none
- Flakes: `not-begun.test.ts` was red in 11 of 24 runs with my first version of (2); the cause is (4), repaired.
- Evidence: eleven other test files that name what changed, 264 of 264; types clean.
- Deviations: on Node 22 `AsyncLocalStorage` hooks promises, and an async recursion without end then ended the worker. The worker is therefore asked for with `--experimental-async-context-frame` where Node allows it. When Node refuses the options of the process for a worker (`--max-old-space-size` in execArgv), it runs without origins, and a late fault then leaves the module not judged.
- Open: a module that adds its own `uncaughtException` listener is called twice by Node (out of scope).
- Next: review; then T-P6-607 on top of it (`tsl/T-P6-607-on-604`).

### 2026-12-29T09:54Z · obj-O2 · review → review
- Did: nothing in the code. The coordinator settled what "less than 5 %" means: processor time. It is about 4 % on Node 26, 2.6 % less on 22.22.0, so the criterion holds.
- Open: the wall time is not settled: 5.8 % more over 12 pairs on Node 26, standard error about 2 points, on a machine with a load of 55 to 80.

### 2026-12-29T10:57Z · obj-O2 · review → review
- Did: the repair of the review, 402939ec9, 38a6c93ff and ca7c4b369 on `tsl/T-P6-604-one-throw`. The default is turned round: a function counts as agreeing only when what its answered calls left behind was seen to end, or was waited for up to the settle bound. Every way in which a worker is dropped goes through `stop()`, and that looks at what is still open. It leaves one record, "the worker was stopped while it held a timer or request of an earlier call, and a fault of that would not have been seen", and each function called since that began to be held is not judged, unless it has a fault of its own.
- Findings of the review: D1, D1b, D1c, D2 and D3 leave that record; `runDrt` with f, g without end and h: `fail`, f not judged, h agrees. D6: the count of the faults uses no method that a module can change. D4 is as before, by the text of the spec. Found on the way: a second worker that does not load counted as an answer and gave the module a block that nobody saw; it no longer does.
- Acceptance: `stopped-worker.test.ts` is new (14 rows). Eleven test files on Node 26, 22.23.1 of Fedora and 22.22.0: 466 and one skipped (it is for Node 22), 467, 467. Every other test file that uses the runner, on Node 26 on the joined head: 380 and the same one skipped.
- Tree: clean
- Baseline-only: none
- Probes: 19 mistakes, each red in the end; four were green at first and gave three rows and one simplification. Most ran before the last small commits.
- Regenerated artifacts: none. The corpus (`drt --profile pr`, one job, Node 26) writes the same bytes as at 26d9d1e4d, with 0.1 to 0.2 % more instructions (three pairs).
- Flakes: none seen
- Evidence: `spec/components/009-drt-encoding.md` §8.3, CCR-EL-604.
- Deviations: rows of `not-begun.test.ts` changed what they expect: they leave a timer open in a worker that is stopped.
- Open: not seen, as before: an `unref()`ed timer, and what comes after the settle bound (the report warns of that). A timer that ended between the last answer and the stop counts as open.
- Next: review of the three commits.

### 2026-12-29T11:10Z · a091-successor · review → done (37e076436, on the head of T-P6-607 as 847174f26)
- **Did:** looked for ways in which a function still counts as compared though its faults were not all seen. On 26d9d1e4d a worker that was thrown away took the open timers of earlier calls with it, and their functions stood as "agree" (D1, D1b, D1c, D2, D3). On ca7c4b369 each of them leaves its record, on Node 26.13.0 and on Fedora's 22.23.1; a module that changes `Map` (D6) is found; `runDrt` with f, g without end and h: `fail`, f not judged, h agrees. I read each case in which `stillOpen` says nothing; all are right as far as Node's list of active resources goes.
- **The limit that stays, older than this task:** what Node does not list is not seen, and nothing warns of it: `crypto.pbkdf2`, `crypto.subtle`, `zlib.gzip`, `Atomics.waitAsync`, `AbortSignal.timeout`, an `unref()`ed timer; by chance `fs.readFile` with a callback on Node 26, and messages of a channel and `WebAssembly.compile` when a worker is stopped. By the author's account no function that the translator accepts can leave such work. 37e076436 says it in §8.3, §8.5 and `docs/cli.md`; T-P6-616 is to end it.
- **Commands:** nine test files (stopped-worker, one-throw, tsrunner, run, probe, starved-worker, not-begun, endless-cases, drt-gate) on ca7c4b369, Node 26: 411 passed, one skipped (it is for Node 22). 37e076436 changes only words.
- **Not run by me:** the test files on Node 22, the times, the bytes of the corpus report and the mistakes: these are the author's. About 4 % more processor time on Node 26 is near the 5 %. The gate (the merge runs it), `pnpm check` (sentinel, §9.2).
- **Valid for:** this head, and a move of it where range-diff shows only "=".
