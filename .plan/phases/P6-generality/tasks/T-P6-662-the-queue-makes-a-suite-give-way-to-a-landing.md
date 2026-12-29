---
id: T-P6-662
title: "A suite that no gate started gives its place to a landing that is held back, and goes on afterwards; one of them at a time while a gate runs"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-29T21:22Z
size: M
priority: critical-path
depends_on: [T-P6-447, T-P6-452]
human_gate: null
touches:
  - "scripts/heavy.mjs"
  - "scripts/lib/check-slots.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/generators.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/check-steps/README.md"
  - "tests/test-reuse.test.ts"
  - "tests/heavy-queue.test.ts"
  - "tests/heavy-guards.test.ts"
  - "tests/check-slots.test.ts"
  - "tests/memory-scope.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-662 — The queue makes a suite give way to a landing

> **Filed and claimed 2026-12-29 under PROTOCOL §16** (O3) by a091-successor-2 on the coordinator's order. Built directly after the hand mutants of T-P6-447 and T-P6-452. Apart from T-P6-656, which changes when a run of a landing starts and not who has to end.

## Goal
A run of a landing never waits longer than about a minute for a place that a suite of a task holds. Nobody needs a wrapper for that.

## Why
By PROTOCOL §9.2 each author now runs whole suites before `done`. On 2026-12-29 at 22:18 such suites of two tasks held places while place 1's gate had the suites of tsir, smt and front waiting. T-P6-447 gives a place beside a run of low weight to a landing, but that run goes on and uses the processor and the memory. Until this task lands, `~/.local/state/tslean-sentinel/suite.mjs` does it, when an author uses it.

## Instructions
1. A suite run of `heavy.mjs` without `--train`, and not below a gate, ends its command when a run of a landing has waited longer than 60 s (`landingWaits`). It gives its place back, takes a new ticket, and starts the command again when it is next.
2. What it had finished stays: the records of the test files that were green are written before its command ends.
3. While a gate runs, at most one such run is live; the others wait and say why. **Limit:** "a gate runs" means that one of its runs is live or waits in the queue. Between two of them a second suite can start (accepted by a16a6959638695214, 2026-12-30). A `heavy.mjs` from before this task does not know the rule.
4. A run that was made to give way has no result: its exit code comes from the run that went to its end. A run that never gets to its end says how often it gave way.
5. PROTOCOL §9.2 names the queue in place of the wrapper, and the wrapper goes.
6. A suite that has been in the queue for 30 minutes, counted from its first ticket, is not ended any more (yes of the coordinator, 2026-12-29). Reason: by T-P6-447 such a run starts beside landings that follow one another for hours; without this rule it would be ended again and again and never finish. Price: a landing can run beside one suite of weight 5, which holds no place of it.
7. A generator of a landing place (`scripts/lib/generators.mjs`), which runs without `--train`, is not ended. It waits for no suite of a task and no landing, only for the generator before it, and a suite of a task gives way to it as to a run of a landing and does not start again while it waits (coordinator, 2026-12-29): a landing depends on it, and nothing of a generator that is ended stays.

## Acceptance criteria
- [ ] A row for each side of 1: longer than 60 s and not; a landing and another run; a suite of a task, one with `--train`, one below a gate, a full check
- [ ] A file that was green before the run gave way is not run again
- [ ] While a gate runs a second suite of a task waits; without a gate both run
- [ ] A signal from outside still ends the run for good
- [ ] A row for each side of the 30 minutes
- [ ] Rows for 7: a generator beside a suite of a task and beside a landing, a second generator, a suite that gives way to a generator

## Handoff log
