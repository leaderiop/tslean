---
id: T-P6-433
title: "Six suites waited while 58 % of the processor was idle, because one suite only may run beside a full check: the idle processor and the memory decide, up to the number of runs the idle rule can carry"
phase: P6
lane: process
status: claimed
owner: obj-O3-375
claimed_at: 2026-12-27T21:25Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/check-slots.mjs"
  - "scripts/heavy.mjs"
  - "scripts/check-steps/README.md"
  - ".plan/PROTOCOL.md"
  - "tests/heavy-queue.test.ts"
  - "tests/heavy-guards.test.ts"
  - "tests/suite-record.test.ts"
  - "scripts/lib/gate-rules.mjs"
  - "tests/gate.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-433 — The idle processor decides how many suites run

> **Filed 2026-12-27T21:25Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
A suite waits for processor or memory that is missing, and not for a count, as long as the full check keeps its right of way.

## Why
On 2026-12-27 at 22:23:50 one full check and one suite ran, 58 % of the processor was idle and six suites waited, three of them the gate of a critical repair. In a sample every 30 s from 22:12 to 22:24, 22 samples had the head of the queue held by the count alone, and in 19 of them 25 % or more was idle; at least 43 GiB of memory were available all the time.

## Read first
- `scripts/lib/check-slots.mjs` (`nextInQueue`, `heldBack`), "The heavy-run queue" in `scripts/check-steps/README.md`, T-P6-167 (two suites beside a full check, taken back on 2026-12-25; both causes are repaired since).

## Instructions
1. The bound on the number of runs follows from the idle rule: each start needs a quarter of the processor, so four runs together, a full check counted as one.
2. A full check starts when at most one suite is live, and holds back the suites behind it, as now.
3. The memory a suite needs to start grows with the suites that are live.
4. Say in the usage and in PROTOCOL §14 how a run of a gate that is about to merge goes first.

## Acceptance criteria
- [ ] Rows with a simulated clock, processor and memory; hand mutants
- [ ] A rule for going back, with what is read for it
- [ ] The waiting time before and after, from the same sampler, and whether the full check got slower
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
