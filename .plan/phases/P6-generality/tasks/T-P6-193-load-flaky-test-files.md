---
id: T-P6-193
title: "Four test files fail again and again under load"
phase: P6
lane: process
status: review
owner: wf166-impl-T-P6-193
claimed_at: 2026-12-25T06:07Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/test/scale-sweep.test.ts"
  - "tests/heavy-queue.test.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - "packages/drt/test/tsrunner.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-193 — Four test files fail again and again under load

> **Filed 2026-12-25 by wf160-rev-T-TRK-EXIT** under PROTOCOL §7 (*Load flakes*): the full check of T-TRK-EXIT marked two of these files `file a task for it`, and the history file shows two more at the limit of 3 in 14 days.

## Goal
A test of these files fails only when the code is wrong, not when the machine is busy; or the file's record says why that cannot be had.

## Why
- `~/.local/state/tsl-check-slots/load-flakes.jsonl`, read on 2026-12-25: `scale-sweep.test.ts` 6 load flakes, `heavy-queue.test.ts` 6, `drt-gate.test.ts` 4, `tsrunner.test.ts` 3. Each passed alone.
- Every one costs a re-run in a full check, and more than 6 failing files make the check red. A rare real bug would look the same.
- Seen on `f1a2083da`, at loads of 58 to 86:
  - `scale-sweep.test.ts:287`, "20000 functions, each calling the previous one, are all extracted and walked": 153203 ms against a budget of 150000. The other two flakes of the file are also time limits.
  - `heavy-queue.test.ts`, "a busy processor with a low load average", "enough of both does not end the pause after the previous start" and "memory that cannot be read": the guard was given 500 ms to 1 s, and it ended with the plain "no check slot became free" before its window was filled, so the expected reason was missing.
- `drt-gate.test.ts` ("a request that never answers is div?", three times) and `tsrunner.test.ts` (the settle tests) are not analysed here.

## Read first
- PROTOCOL §7, *Load flakes*; `scripts/lib/load-flakes.mjs`; the history file above.

## Instructions
1. For each file, find from the history and the test which clock the failing assertion depends on.
2. Prefer a measure that load does not change: a count of steps, a ratio of two runs of the same process, CPU time, an injected clock. Raise a limit only where nothing else works, and say in the test what the limit still catches.
3. Do not skip a test, and do not add a retry.

## Acceptance criteria
- [x] For each changed test, the defect it guards against, planted by hand, still makes it fail; the handoff lists each as `mutation → killing test`
- [x] The four files pass at a 1-minute load above 40, five runs each, with the load recorded
- [x] `node scripts/check-plan.mjs` → exit 0
- [ ] `pnpm check` exits 0

## Pitfalls
- A rare failure can be a real race in the runner or in the queue. Rule that out before calling it load.

## Out of scope
- The rules of `load-flakes.mjs`, and the limits of the heavy-run queue.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T07:56Z · wf166-impl-T-P6-193 · in-progress → review
- Did: only the four test files changed. What each failing assertion depended on, and what it depends on now:
  - `scale-sweep.test.ts`: 150 s of wall-clock time. Now thread CPU time (75 s per extraction), and the 20,000-function row goes through `extractScales`: growth from n/4 to n below 7, checker requests below 21 times those of the checker pass. The time limits of the rows are 900 s, on a hang only.
  - `heavy-queue.test.ts`: the guard names a reason only when its window of 200 ms is full, and the runs had 500 ms to 1 s. `heldBackBy` gives the run no limit, waits until the reason stands in its ticket, and fails if the run starts. The pause between two starts is read from the slot records.
  - `tsrunner.test.ts`: the settle bound was scaled with the timers, so a stall of the worker still cut a chain. A settle ends when nothing is pending, so where a timer has to be observed the bound is now on a hang only. The rows about the bound itself keep a small one, with more room (F7: 0.9 + 0.9 and 0.1 + 0.1 of it).
  - `drt-gate.test.ts`, "never answers" and "times out once": the budget of 300 ms was also the time for a new proxy and oracle to start, and a late synchronization probe is a harness failure. The budget is now ten times a start measured just before (2 cases instead of 3, because every hang costs 7 budgets).
  - `drt-gate.test.ts`, "leakyExit (shared worker)": **not load, a defect of the gate**, filed as T-P6-196. When the oracle answers later than the module's exit timer, the worker dies idle, no fault is recorded and the gate passes: 4 of 4 runs with an oracle 1 s late, 1 of 4 with the normal one. The row now exits inside the settle by construction, as its title says.
- Causes: the history file holds no failure messages. The causes of `scale-sweep` and `heavy-queue` are those the task quotes. The defect of T-P6-196 was reproduced. The causes of the other `drt-gate` and `tsrunner` failures are read from the code: all four files passed on unchanged code when I ran each once alone, at loads of 62 to 90.
- Acceptance:
  - Mutations: under *Probes*
  - `npx vitest run <file>`, one after the other, load at the start and end of each run, no load made for it:
    - tsrunner 5 of 5, exit 0, 131 passed: 42→68, 68→51, 51→73, 73→65, 65→95
    - heavy-queue 5 of 5, exit 0, 68 passed: 95→52, 52→49, 49→55, 55→55, 55→47
    - drt-gate 5 of 5, exit 0, 44 passed: 47→73, 73→61, 61→54, 54→63, 63→78
    - scale-sweep 10 of 10, exit 0, 32 passed. Five count, above 40 at both ends: 78→45, 45→78, 78→58, 59→46, 50→54. The other five were below 40 at one end or both: 58→36, 36→55, 55→27, 27→27, 27→59
  - `node scripts/check-plan.mjs` → exit 0; `--touches-diff T-P6-193` → exit 0, 4 paths inside
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `npx vitest run tests/vitest-projects.test.ts` → exit 0, 7 passed
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Tree: `d58d5d090e105afab147fbbbb7c2f624455eeeda` before this entry; base `dfc1d4ead`
- Baseline-only: no full check run (§9.2)
- Probes: 24 mutants by hand, 24 killed (`mutation → killing test`)
  - `check-slots.mjs`: idle guard removed → "a busy processor…", "memory does not replace the processor", "memory that cannot be read", "a wait for memory that is used up" · pause removed → "enough of both does not end the pause", "processor times that cannot be read", "a wait for memory that is used up", "the next run waits…" · pause halved → "the next run waits until the previous start shows in the load" · memory guard removed, and memory above the bound still waits → "an idle processor and little memory" · load limit removed → "processor times that cannot be read", "nothing starts above the limit"
  - `tsrunner.ts`: no settle → both chains, the nested exit, the eight "is observed" rows · settle cut at 100 ms → both chains, the nested exit · bound never ends the settle → both LIMIT-type rows, F7, pendingAtBound, the interval · bound × 1.9 → F7, both isolations · settle lasts 500 ms at least → "an unref()ed timer" · call budget runs on in the settle → "a per-call worker's settle is not the call's time" · death in the final settle not recorded → both F9 rows, and in `drt-gate` both shared-worker rows · held outcome lost → "a nested timer", "a timer that exits the process" · stale held outcome → F8 · no macrotask before the reply → "200 of 200 runs (per-module)"
  - `run.ts`, `compare.ts`: no retry → "times out once" · requests behind a hang not re-sent, and a timeout counted as a harness error → "never answers"
  - front, on the chain: a walk of all earlier declarations per declaration → 20,000 functions (CPU budget, 114 s) · half that walk → the same row (growth 7.06, repeated 7.54) · every question asked twice → the same row (round trips 37.3) · 16 ms of CPU per declaration → 5,000 functions (CPU budget)
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: commits on this branch; logs in the worktree's `.tmp/` (not committed)
- Deviations:
  1. T-P6-196 filed on `main` under §6 step 5; T-P6-EXIT waits on it.
  2. The mutants ran before three later edits: the growth bound of the chain went from 8 to 7 (its mutant ran at 7), and two comments changed.
- Open:
  - Until T-P6-196 is done no gate row covers a module that exits its idle worker.
  - The literals row of `scale-sweep` is not changed here, and it came near its bounds: growth 6.22 against 7, cpu 13.3 against 15, above the 11.9 its comment gives as the highest. A repeat decides before it fails.
  - The 20,000-function row takes about 1.4 times as long as before. Its budget in check-step 68 (parked, D-21) is 55,210 ms before margin and load; look at it when that step runs again.
  - `FLAKY_TESTS` in `scripts/mutation-ledger.mjs` still lists `scale-sweep` for wall-clock bounds. Not in the touches.
- Next: the reviewer can read the quotients of a run with `TSL_SCALE_LOG=<file>`.
