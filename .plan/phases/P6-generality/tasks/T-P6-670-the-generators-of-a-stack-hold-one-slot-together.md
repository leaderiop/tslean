---
id: T-P6-670
title: "The generators that a stack asks for hold one slot together, from the first to the last"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-29T23:11Z
size: S
priority: critical-path
depends_on: [T-P6-662]
human_gate: null
touches:
  - "scripts/run-generators.mjs"
  - "scripts/lib/generators.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/check-slots.mjs"
  - "scripts/heavy.mjs"
  - "scripts/gate-together.mjs"
  - "scripts/check-steps/README.md"
  - "tests/run-generators.test.ts"
  - "tests/heavy-guards.test.ts"
  - "tests/heavy-queue.test.ts"
  - "tests/gate-together-made.test.ts"
  - "vitest.config.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-670 — The generators of a stack hold one slot together

> **Filed and claimed 2026-12-29 under PROTOCOL §16** (O3) by a091-successor-2 on the coordinator's order. A task of its own, so that T-P6-662 is not late.

## Goal
A stack that is prepared for a landing asks the queue once for all its generators.

## Why
In the night of 2026-12-29 to 30 the generators of the big stack waited 1,175 s for a slot, and each of three runs asked again: an hour of waiting for work of minutes (count of the coordinator).

## Instructions
1. One command runs, in the order of `MAKERS`, each generator that the changed files ask for: `node scripts/run-generators.mjs [<base>]`. It takes one slot and holds it from the first to the last. When none is asked for, it takes no slot and says so.
2. The queue takes that command for a generator, as T-P6-662 takes a single one. The single commands stay as they are.
3. `gate-together.mjs` uses the same way for the generators that it runs, if that keeps its check of what each one writes, behind which branch.
4. A generator that prepares a landing does not wait for 25 % of idle processor; the coordinator asks for 10 % at a low weight. T-P6-662 goes further: the first generator does not look at the processor at all. Decide with a measurement whether a bound of 10 % is better, and write a row for the one that stays. What can still hold it: memory, the 40 s after another start, and another generator.
5. The first red generator ends the command with its exit code, and the output names it.

## Acceptance criteria
- [ ] Rows: two generators with one slot and one wait; none asked for, no slot; a red one in the middle ends it
- [ ] Rows for 4: at the idle share that lets it start, and for a suite of a task at the same share, which waits
- [ ] The wait and the run time of the generators of one stack, before and after

## Handoff log
