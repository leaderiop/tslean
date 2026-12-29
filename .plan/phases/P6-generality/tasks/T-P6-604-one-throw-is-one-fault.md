---
id: T-P6-604
title: "A runner fault belongs to the function of its call, once, on every Node we allow; where nobody knows whose it is, no function of the module is judged"
phase: P6
lane: drt
status: claimed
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
- [ ] `tsrunner.test.ts` is green on Fedora's 22.23.1, on the pinned Node with and without `--no-node-snapshot`, and on Node 26
- [ ] Rows: one throw is one fault for a timer, `nextTick` and a microtask; two timers that throw the same object are two; two throws with the same text are two; each red without its rule
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

- [ ] Rows: a late fault of `f` during the calls of `g`, in both orders of declaration; more than 64 faults of `f` and one of `g`; a fault of no known call leaves `g` not judged, with the reason, in `drt` and in what `verify` and `report` read; each red without its rule
- [ ] The report of the corpus is the same bytes, and its time grows by less than 5 %, on Node 26 and on the pinned one

## Out of scope
- A module that adds its own listener for `uncaughtException`: Node calls that twice too, and it is not ours to change.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
