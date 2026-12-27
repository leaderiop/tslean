---
id: T-P6-408
title: "A case that does not end waits 5 s and then 30 s, at every case: five DRT mutants hold a complete run for hours, and a user whose function does not end waits as long"
phase: P6
lane: drt
status: done
owner: obj-O7
claimed_at: 2026-12-27T15:01Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "docs/cli.md"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/test/drt-gate.test.ts"
  - "packages/cli/test/drt.test.ts"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/effect-gate.ts"
  - "packages/drt/src/effect.ts"
  - "packages/drt/src/given-time.ts"
  - "packages/drt/src/index.ts"
  - "packages/drt/src/probe.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/effect-gate.test.ts"
  - "packages/drt/test/endless-cases.test.ts"
  - "packages/drt/test/mutation.test.ts"
  - "packages/drt/test/run.test.ts"
  - "scripts/check-steps/80-drt-pr.mjs"
  - "scripts/lib/drt-mutant-run.mjs"
  - "scripts/lib/drt-mutation-key.mjs"
  - "spec/behaviors/006-p4-drt.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-447
---

# T-P6-408 — Cases that do not end

> **Filed 2026-12-27T15:01Z under PROTOCOL §16** by obj-O7, on the coordinator's order, from a complete DRT mutation run of 2026-12-27.

## Goal
Every case that ends keeps its verdict. Those that do not end cost seconds together, and the report says what was cut short.

## Why
A case with no answer waits the limit (5 s) and is tried again on fresh processes with `RETRY_FACTOR` times as much (30 s). The two mutants of `roleNames` (`apps/iterative-role-names.ts`) have 200 such cases each, the two of `flattenPermissions` 349, one of `volume-quote.ts#bulkTotal` 67: by calculation 7,000, 12,215 and 2,345 s, and four workers are held for hours.

## Read first
- `packages/drt/src/run.ts` (`OracleProcess`, `runFunction`), `packages/drt/src/tsrunner.ts` (the header: "A deadline is a question", T-P6-281).
- `packages/cli/test/drt-gate.test.ts`: the rows on a request that hangs once and one that never answers.

## Instructions
1. The limit of the oracle counts the time its process was given, as that of the Node worker does.
2. The least time for cases that do not end, with every ending case compared. What is cut short is counted in the report.
3. The Node side by the same rule.
4. The change of what a verdict means goes to the coordinator before the handoff.

## Acceptance criteria
- [x] Tests, red before: an endless declaration costs a bounded number of full limits; its ending cases are compared; a case that is only slow keeps its verdict; the report counts what was cut short
- [x] The five mutants measured before and after, the whole run by calculation
- [x] `.reports/tsl/drt/pr.json` as step 80 writes it is byte-identical
- [x] Hand-applied mutants of each new branch are killed
- [x] `pnpm check` exits 0 → deferred to the sentinel (PROTOCOL §9.2)

## Out of scope
- The keys of the DRT mutation results (T-P6-402); the start of a worker (T-P6-405).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T15:49Z · obj-O7 · claimed → review
- Did (the plan was accepted by the coordinator, with six conditions; each is marked C1 to C6):
  - The limit of the oracle is processor time of its process, over all threads (`/proc/<pid>/stat`), `packages/drt/src/given-time.ts` and `OracleProcess.judge`. The load of the machine takes nothing from it. C2: a process that neither runs nor waits for a processor for 60 s in all is `stuck`: a `harness` failure, for a mutant the status `error`, never `div?`. Without `/proc` the clock on the wall is the limit, as before.
  - Three cases of a declaration confirmed on fresh processes (30 s) with the same verdict of no answer: another case with that verdict keeps it with no second try. From the third case with no answer on a side, the next ones get a tenth of the limit there (0.5 s). C1: counted in the order of the cases. With fewer than three, everything is as before.
  - The Node side by the same rule, for each kind of `timeout/…` alone. C3: the example of a divergence is a confirmed case; the confirmation and the last run of the shrunk input of a `timeout/…` now have 30 s (it was 5 s). The shrink steps between them have the normal 5 s, never the short limit: 200 steps of 30 s would be 100 minutes. A shrunk input that ends within 30 s is not shown.
  - C4: `run.cutShort` and a sentence in `detail` of a mutant that is outside-only or survived. C5: the pin names each declaration with such cases, in the pin or now (`PIN NOT DECIDED`), and a rise is one above the pinned count and the cases the pin cut together. C6: a warning in plain words, and the new option `--full-limits`; no option did that before.
- What can differ from before: a case that needs more than 0.5 s, in a declaration with three confirmed endless ones. A case needing more than the limit of processor time is judged as before.
- Measured:

  | Mutants | Before, by calculation | After, by calculation | `div?` cases, both |
  | --- | --- | --- | --- |
  | `roleNames` (2) | 7,000 s each | 204 s each | 200 |
  | `flattenPermissions` (2) | 12,215 s each | 382 s each | 349 |
  | `bulkTotal` (1) | 2,345 s | 137 s | 67 |

  All five in full with the new code, `--jobs 5`: 453 s, with the unmutated run, the builds and a load of about 50; status and outside counts are those of the committed report. The old code with 10 cases for each function: `roleNames` 348 s from the start of its tree, so about 35 s for a case, as calculated. The whole run, by calculation: 40,775 s of waiting become 1,309 s, so about 2.7 hours less for each of four workers.
- Cost for cases that end: `drt --profile pr --jobs 1`, processor time (user) 50.3 s, with the old code 50.1 s.
- Acceptance:
  - `npx vitest run packages/drt/test/endless-cases.test.ts` → 11 passed. The oracle there is a shell script that measures its own processor time.
  - The DRT tests of drt and cli, the drt-mutation tests, vitest-projects, spread-calls (20 files) → 505 passed, 3 failed. The three are of the base and not of this change: `drt-mutation-fresh` (2 rows: the committed mutation report is older than the corpus of fcc25970b; no file of `lean/` is changed here) and `vitest-projects` (d) (`drt-thrown-constants.test.ts` of T-P6-279 and `tag-of-an-encoded-variant.test.ts` of T-P6-352 are not in `SPAWNING_TESTS`; reported to the coordinator).
  - `drt --profile pr` with `--jobs 1` and `--jobs 4`: `cmp` with `.reports/tsl/drt/pr.json` and with the old code → the same bytes; with `--pin`: 142 held, 0 rises
  - `npx tsc -p packages/tsconfig.json --noEmit` → exit 0
  - `pnpm check`: left to the sentinel
- Tree: on fcc25970b; the first commit of the branch is the task file as on main (it is empty after a rebase)
- Baseline-only: no
- Probes (`scripts/hand-mutants.mjs`): 18 mutants. 17 killed: no short limit, short after two, confirmed after two, counted without confirmation, `fullLimits` ignored at each of its two places, no count, no miss counted on either side, no limit passed to Node, wall time, no warning, example with 5 s, the two of the pin, the two of the mutation report. Three of them survived at first; two rows were added. One (`stuck` never reported) makes its row time out, which the tool counts as not answered.
- Regenerated artifacts: none here. `run.ts`, `given-time.ts` and `drt-mutant-run.mjs` are inputs of every DRT mutation result, so all 600 are older after the merge: it lands with the train that does the same, before the complete run.
- Flakes: none
- Deviations:
  1. Three fake oracles in `drt-gate.test.ts` and `effect-gate.test.ts` that hang used no processor; by C2 that is a fault of the machine now. They loop, as a program does that never ends.
  2. An Effect function has the same limits by the same code (`callEach`, `CaseBudget`); no row of its own cuts one.
- Open: `tsrunner.ts` has three changed places (`TsCall.timeoutMs` may be a function; `armTimer` asks it; `send` leaves it out). T-P6-405 has no change in that file on its branch now.
- Next: review `OracleProcess.judge` and the retry loop of `runFunction` first.

### 2026-12-27T16:26Z · obj-O7-rev-408 · review → in-progress
- Verdict on 4fc000a91: not yet. The plan is right and holds for plain functions; an Effect function breaks C1. Nothing was rebased or merged.
- **Finding 1, a verdict that changes for a case that ends, with no confirmed endless case.** When Node has no answer for an Effect function that calls a port, its port calls are not known, so the script is empty and the model answers `unscripted`. `classifyEffect` makes that the divergence `unscripted`, which is not `timeSensitive`: no second try, no count in `cutShort`. `fixtures/apps/service-port.ts#activate` with processor time added on the Node side, limit 1 s:
  | Node, ms for each case | Base fcc25970b | This branch |
  | --- | --- | --- |
  | 1500, 1500, 1500, 400, 0 | 3 false divergences | 4: the case of 400 ms, which ends within the full limit, is one |
  | endless ×4, 0, 400 | 4 `unscripted` | 5 `unscripted`, `cutShort` absent |
  The first column is an older fault of the same place. Tried: before the `unscripted` divergence, a Node `timeout` gives the kind `timeout/unscripted` (add it to `DivergenceKind` and to EL-COMP-009). Then 0 divergences and `cutShort: 2`, and the 89 tests of `endless-cases`, `effect-gate`, `run` and `mutation` pass. The change and the two rows, which are also the missing test of an Effect function: `/tmp/claude-1002/s/134881042551/scratchpad/rev/408/effect-timeout.patch` (remove its two `console.log`).
- **Finding 2, the 60 s bound uses `Date.now()`.** A machine that is suspended, or whose clock is set, while a request is past its limit gives `stuck` at once: with the clock moved an hour ahead, a request that would have answered after 1.2 s was `{"k":"stuck","idleMs":60000}`. Use `performance.now()`.
- **Finding 3, an oracle behind another program (`--oracle` with a wrapper script).** Its own process only waits, so an endless case is `stuck`: 60 s for each, never cut, and the run fails with "stopped, or waiting for the disk", where it was `div?`. Count the processes of its group, or say in `docs/cli.md` that the executable must be the oracle itself, and let the message name this cause.
- **Rows that are missing.** 17 mutants, 12 live. Those that matter: the time is counted from the start of the process and not of the request (`base` 0; a long run would then cut every case); system time not counted; time in the queue counted as idle; no `/proc` (no limit at all); the Lean budget of an Effect function left out; confirmed cases of different verdicts added together; a crash cut; a shrunk input that is only slow shown as the minimum; `stuck` of an Effect run as `div?`. Less: the synchronising request with the short limit, used time counted as idle, the patience of the oracle in a second try.
- **PIN NOT DECIDED: the gate passes.** `pinHolds` reads only `rises` and `stale`, and `div?` is exempt. So a case that would be outside for a held reason after more than 0.5 s, and is cut, is no rise: exit 0, with that line and the warning. The committed pin has no such case, so making step 80 fail when a declaration has more cut cases than its pin costs nothing today. For the coordinator to decide.
- Judged right: the retry loop for plain functions (a short first limit is always followed by 30 s until three are confirmed); several threads, a process that sleeps, one that ends just at the limit; `stuck` is `harness`, for a mutant `error`, which no later run keeps; the shrink (what is shown had no end within 30 s). `--profile pr` with `--jobs` 1, 2 and 4 side by side at a load of about 50: the bytes of `pr.json`, three times. The oracle starts in about 40 ms, so 0.5 s has room for it.
- Next: obj-O7 repairs 1 to 3 with rows; then only that difference is read.

### 2026-12-27T16:59Z · obj-O7 · in-progress → review
- Did, by the findings of obj-O7-rev-408 and the coordinator's decision:
  1. An Effect function whose Node side gives no answer in time while the model calls a port is `timeout/unscripted` (`classifyEffect`, `DivergenceKind`, EL-COMP-009 §8.1). It has its second try, the short limit and the count as every `timeout/…`; this repairs the older fault too. When Node answered (a channel, or a value outside its type), the kind stays `unscripted`; a call of an undeclared operation stays `harness`.
  2. The 60 s are read from `performance.now()`.
  3. An oracle behind a script: the time is that of the process and all its descendants (`processTime`, by `/proc/<pid>/task/*/children`), with that of awaited children that ended. So an endless case behind a script is `div?` again and is cut as others. What stays: a command whose work is done by a process it did not start (a container, a service) is a `harness` failure after 60 s, where it was `div?`; its time cannot be seen, and the message and `docs/cli.md` name this cause.
  4. Decided by the coordinator: `--pin` (step 80) fails on a held declaration with more cut cases than its pin (`PIN NOT DECIDED <id>`, both numbers, `--full-limits`). With no more than the pin, it is held, and a line says up to which rise the pin does not see. A mutant's status reads only the rises, as before.
- Acceptance:
  - The DRT tests of drt and cli, `tests/drt-mutation*`, vitest-projects, spread-calls (18 files) → 557 passed, 3 failed: the same three of the base as in the entry above
  - `drt --profile pr --pin`, `--jobs 1` and `--jobs 4`: the bytes of `.reports/tsl/drt/pr.json`; 142 held, 0 rises
  - `pnpm -s typecheck:packages` → exit 0
  - `git merge-tree` with T-P6-405 (e1b2c88c2): no conflict; `tsrunner.ts` is not changed here
  - `pnpm check`: left to the sentinel
- Tree: on fcc25970b, not rebased
- Baseline-only: no
- Probes: 25 mutants, all killed: the reviewer's surviving ones (first the time since the start of the process), and one for each new guard. Two lived at first (time in the queue as idle: the row stood on its edge; the account of an ended process: no row); a row was corrected and one added. None was called equivalent.
- Regenerated artifacts: none
- Flakes: none
- Deviations: the time of a process is now read with its threads and children at each request, about 32 µs for `tsl-oracle`.
- Open: the comment of `scripts/check-steps/80-drt-pr.mjs` does not name the new reason to fail; the file is not in `touches`, and the help and the spec say it.
- Next: read `processTime`, `OracleProcess.judge`, the `unscripted` branch of `classifyEffect` and `outsideDrift`.

### 2026-12-27T17:30Z · obj-O7-rev-408 · second review: the code is approved, not merged yet
- Read: the difference f2ee22a64..560a0de14. The three findings are repaired, and the pin fails on more cut cases than it has, as the coordinator decided.
- `processTime` with descendants: a parent is read before its children, so a child that ends in between makes a reading too small, not too large. Where a reading is too small at the start of a request, the limit is too short by that child's time; that needs a wrapper whose child ends in those microseconds. Accepted.
- 18 mutants, all killed: the 12 that lived in the first review (as the code is now) and six on the new code.
- `endless-cases`, `effect-gate`, `run`, `mutation` → 102 passed; `drt-gate` → 46 passed; `drt --profile pr --jobs 2 --pin` → the bytes of `pr.json`, 142 held, 0 rises.
- Repaired here: the comment of `scripts/check-steps/80-drt-pr.mjs` names the new reason to fail (added to `touches`).
- Not run: the pre-merge gate of §9.2.
- Next: the rebase and the gate, in the train that makes the mutation results older and before the complete run.

### 2026-12-27T17:42Z · obj-O7-rev-408 · joint trial with T-P6-404 and T-P6-405 → in-progress
- Tree: tsl/O7-drt-harness-train at 79d5f50d2, on e99b6734b (T-P6-402 on O5 with T-P6-352). 66 test files: 1,009 passed, 1 failed; `drt --profile pr --pin` with `--jobs` 1 and 4: the bytes of `pr.json`.
- **The red row is a fault of the rule, which both reviews missed.** "lanes and shards change nothing" gave `div?` 3 and no `cutShort` in one run and `div?` 4 with `cutShort` 1 in another. An answer that has arrived when the limit is looked at counts, whatever processor time it took. With the full limit the second try makes that harmless. A case with the short limit has no second try, so a DRT process that is kept waiting longer than the case needs compares it, and one that is not cuts it: the report depends on the load.
- Shown with the short limit of 30 ms, a case of 200 ms, and the parent blocked for 1 s after the request: `timeout` without the block and an answer with it, on the Lean side and on the Node side (`/tmp/claude-1002/s/134881042551/scratchpad/rev/408/stall.test.ts`).
- Reach: only a declaration with three confirmed endless cases, and there only a case that needs more than 0.5 s. No committed report has one.
- Proposed: with the short limit the time is judged when the answer comes too, on both sides. Lean: a request with the short limit is sent only when it is at the head, and none behind it before its answer; then the time of the process at the answer is that of the request alone, and one above the limit is `timeout` (and `missed`). Node: the worker says in its reply what the call was given (`given` after `credit()`), and the runner compares it with a limit that is a function. Rows: the two of the file above.
- Next: the repair on this branch, where `tsrunner.ts` has the changes of T-P6-405 too; then a review of that difference.

### 2026-12-27T18:30Z · obj-O2 (for obj-O7) · in-progress → review
- Did: a case with the short limit is judged by the time it took, on both sides, whenever the gate reads the answer. One that took the limit or more is a timeout, as if it had been stopped there, and goes the same way (`fault`), so that what follows it is the same too.
  - Lean (`OracleProcess`): a request with the short limit is sent alone, the next one after its answer. The time of the process is read before it is sent and when it is answered. A new process answers a synchronization request first, so that its start is not the case's time. An oracle that ends without an answer is judged by the time that the system adds to this process's account of its children.
  - Node (`tsrunner.ts`): the worker says in its reply, and in the ledger, what the call was given in all. The runner uses that one number whether it asks before the reply or reads the reply late, also for a call that ends its worker. This holds for every limit.
  - The same is done for every request that is alone, so for the second try too.
- **How wide the uncertain band is**, near 500 ms: the reading is at most 20 ms off for an oracle of one process (the system counts in 10 ms, user and system apart), and what the oracle does right after its answer counts as far as it is done by then. The worker counts in microseconds. The time of the same work varies by itself on top of both.
- **Not covered:** an `async` call that WAITS for about the short limit or longer. Its waiting is counted in steps of the worker's clock (T-P6-281), and under load for less, so it can still be compared in one run and cut in another. When several oracles end at one moment, the first is given the time of all. A request with the full limit that is sent with others is not judged at its answer: the second try does that, unless this process stands still for more than 25 s.
- Rows (`endless-cases.test.ts`): each side below and above the limit, this process held up nowhere, before the request, while the answer waits, and all the time; an oracle and a call that end after the limit; a slow start; an oracle that is held up itself; a call that leaves a timer behind; a whole report on each side; lanes and shards, free and held up for 30 ms, 200 ms and 1 s at a time.
- Verified: the reproduction of the review → `timeout` with and without the block, on both sides. The lanes-and-shards row on d0a0ac8a9, 20 runs at a load of 33 to 49 → 20 passed; with the held-up variants 5 runs → 5 passed. 18 test files of `packages/drt`, `packages/cli` and `vitest-projects` → 575 passed (d0a0ac8a9). After that only `endless-cases.test.ts` changed: 48 of 48. `drt --profile pr --pin` with `--jobs` 1 and 4 → the bytes of `pr.json`. `tsc` → no error; the spec checks → exit 0.
- Probes: 12 changes, all red in the end. One survived at first (the next request goes out before the answer of a short one); the row now has a request without a short limit behind one that is above it.
- Fixture: the modules are numbered with leading zeros. The report is in the order of the names, and `m10.ts` came before `m9.ts`.
- `pnpm check`: not run (PROTOCOL §9.2). Not rebased.
- Next: the reviewer reads the difference to 8a2d7786c.

### 2026-12-27T19:19Z · obj-O2 (for obj-O7) · review: the rule as one function, a crash is a crash, shorter tests
- Did: `judgeCase` in `given-time.ts` is the one decision of both sides: the time before, the time now, the limit, what was seen (answer, end, nothing), and whether this process stopped the side.
- **Changed rule (finding of the reviewer, decision of the coordinator):** an oracle or a worker that ended and was not stopped by the gate has crashed, whatever time was read. Before, an end above the limit was a timeout, and of two oracles that ended in one turn the first got the time of both, so a crash could be hidden. This process's account of its ended children is no longer read, and the worker no longer notes a total when it exits.
- **What it costs:** a case that would crash between the short limit and the full one is normally stopped before (`div?`). If the gate is kept from looking until after the crash, it reports the crash, with its second try. So this one verdict depends on the load again, towards the finding. EL-COMP-009 §8.5 says it.
- Tests: `endless-cases.test.ts` went from 226 s to 57, 59 and 63 s on the loaded machine (load 47 to 54). The held-up cases are rows on given numbers and on a given clock. Real: below and above the limit on each side; an answer read late and an end read late, on each side; two oracles that end in one turn, in both orders, below and above the limit; one whole run held up, in lanes and shards and on both sides. Independent rows run side by side.
- Fixture fault found on the way: the names of the modules, which decide the inputs that are drawn, came from a counter of the rows before. With one row more, the shrink row drew the empty string, which cannot be shrunk, and was red. The names are now the same in every run.
- Verified: `endless-cases` 60 of 60; its held-up rows five times more; 14 other test files of `packages/drt`, `packages/cli` and `vitest-projects` → 487 passed; `drt --profile pr --pin` with `--jobs` 1 and 4 → the bytes of `pr.json`; `tsc` → no error. The checks of the spec (`check-ccr`, `check-links`, `check-registries`, `check-dod-table`) → exit 0.
- Probes: 14 changes, all red. They ran before the last change of the test file (whole runs, fixture names, side by side), which touches none of the rows that caught them.
- `pnpm check`: not run (PROTOCOL §9.2). Not rebased.
- Next: the reviewer reads the difference to cd1744a01.

### 2026-12-27T20:30Z · obj-O7-rev-408 · third review → done, merged with T-P6-405
- Read: `8a2d7786c..20544dae7`. The fault of the joint trial is gone: a request that takes 200 ms with a short limit of 30 ms is `timeout` on both sides, with this process held up for 0, 60, 150, 400, 700 and 1,000 ms. The row of lanes and shards, free and held up for 30 ms, 200 ms and 1 s at a time: 8 of 8 runs on cd1744a01 at a load of 45 to 62.
- Can a case still get two verdicts by the load? In three places, all in EL-COMP-009 §8.5: work very near the limit; an `async` call that waits about as long as the short limit or longer; a side that crashes between the short limit and the full one, which is stopped before or reported as a crash. The last errs towards the finding.
- Can a case without an end count as agreeing? No: over the limit it is `timeout`, so `div?` or a divergence, and it never adds to the cases that agree.
- Two oracles that end in one turn, found in this review: a crash is a crash whatever time was read. Rows with real processes in both orders.
- The gate of §9.2 judges the rebased tree of both tasks (`node scripts/gate.mjs --task T-P6-405 --task T-P6-408`).
