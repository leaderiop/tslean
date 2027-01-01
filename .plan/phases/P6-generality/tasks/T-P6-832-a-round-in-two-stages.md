---
id: T-P6-832
title: "A round in two stages: the dear tests begin when the cheap ones are green"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2027-01-01T14:56Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "scripts/gate-together.mjs"
  - "scripts/heavy.mjs"
  - "scripts/test-record.mjs"
  - "scripts/lib/first-stage.mjs"
  - "scripts/lib/gate-places.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/gate-words.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "tests/gate.test.ts"
  - "tests/gate-stages.test.ts"
  - "tests/gate-table.test.ts"
  - "tests/gate-together.test.ts"
  - "tests/first-stage.test.ts"
  - "tests/heavy-queue.test.ts"
  - "tests/test-reuse-commands.test.ts"
  - "tests/support/gate-world.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-832 — A round in two stages: the dear tests begin when the cheap ones are green

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, on the order of the coordinator.

## Goal

A round that is red for a cheap reason costs its cheap checks, and not the dear test files too. No test is dropped, and none that stage 1 ran green runs again in stage 2.

## Why

In the 24 hours to 2027-01-01 15:10 the landing places used 1,317,600 s of tests for 37 landings with 77 tasks. 527,900 s of it were red rounds. The test files that the first stage takes were 24 % of the seconds of those rounds, and nearly each of them had a red there. About 151,000 s a day would not have run twice for one landing, about 2,000 s per landed task.

## Plan

1. Stage 1: all checks under 100 s, those that the table names with a reason, and of the suites of front, translate, cli and drt the files that took 40 s or less the last time, or have no time. A red one lets the others of stage 1 run to their end, then the round is over.
2. Stage 2: the dear checks and test files.
3. The clock: a green round does not become longer by more than five minutes. When all of stage 1 has begun and a quarter of the processor has nothing to do, stage 2 begins ahead.
4. Stage 2 is refused for a task that the other place judges already.
5. PROTOCOL §9.2: the order of a round, by the coordinator: a task belongs to one place from its first round; everything accepted joins before stage 2; then the round is closed; a green head is not joined with others and judged again, and after a rebase only that runs again whose files changed.

## Acceptance

- [ ] Rows for: a red of stage 1, stage 2 begun ahead and ended, nothing run twice, totals of the whole suite, the refusal of a task at two places
- [ ] PROTOCOL §9.2
- [ ] Clock and seconds of the next three rounds, beside the old order

## Handoff log
