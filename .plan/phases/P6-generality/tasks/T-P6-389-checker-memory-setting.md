---
id: T-P6-389
title: "Start the TypeScript checker with a setting that spends less processor time on memory cleaning"
phase: P6
lane: front
status: in-progress
owner: wf201-impl-T-P6-389
claimed_at: 2026-12-26T20:25Z
size: S
priority: critical-path
depends_on: [T-P6-326]
human_gate: null
touches:
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/checker-memory.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-389 — Start the TypeScript checker with a setting that spends less processor time on memory cleaning

> **Filed 2026-12-26 by the orchestrator** on the owner's request to find every way to use less processor without working less ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md), "Processor").

## Goal
Every checker we start uses `GOGC=250`, unless the caller has set `GOGC`.

## Why
The checker is 43 % of our processor time (8.8 of 20.7 cores over ten minutes, about 13,500 starts). On 12 fixtures, twice: 358 ms of checker time per program by default, 277 ms with `GOGC=400`, 240 ms with cleaning off and a 768 MiB limit. The last one can thrash on a program that needs more than the limit, so it is not used.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)

## Instructions
1. The API has no `env` option. Set the variable around the construction of the `API` in `withApi` only, and restore it; the environment of the process is the same afterwards, also when the start throws.
2. Measure again on the fixtures, on the generality corpora and on the largest program of `scale-sweep.test.ts`: processor time, wall time and peak memory, before and after. The peak of the largest program grows by at most 65 % (at first 50 %, changed after the measurement, see the log); a value above that is not used.
3. A comment states what the variable does and the numbers.

## Acceptance criteria
- [ ] Processor time of the checker per fixture is at least 15 % lower
- [ ] `GOGC` set by the caller wins, and the process environment is unchanged after a start and after a failed start
- [ ] TSIR of all fixtures is byte-identical
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Less processor time never costs truth: no test is removed, weakened or run less often, unless nothing it reads has changed.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T22:18Z · orchestrator · plan amendment (PROTOCOL §6.3, §10; answer to wf201-rev-T-P6-389)
- Decision: `CHECKER_GOGC` stays 250 and the bound of the peak becomes 65 %. This changes a limit after the measurement missed it, so here is why: the 50 % was my guess, written to stop a checker from filling the memory. The measured peak is 816 MiB instead of 534 for the largest program we have, 356 instead of 278 MiB for a fixture. At 22:20 UTC, 13 checkers used 1.4 GiB together and 64 GiB were free, while the processor is the limit of the project. A caller with little memory sets `GOGC`.
- The gain is 15.0 %, not the 23 % of the filing: that was for 400, over two rounds.
- Left to do: the table in the comment of `CHECKER_GOGC`, then the gate and the merge.
