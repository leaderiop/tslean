---
id: T-P6-794
title: "The gate takes throw-free and the long generators from the preparation, and an early red of the readers ends nothing"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-31T20:39Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "scripts/gate-together.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/run-generators.mjs"
  - "scripts/lib/step-record.mjs"
  - "tests/support/gate-world.ts"
  - "tests/gate-stages.test.ts"
  - "tests/gate-together-made.test.ts"
  - "tests/gate-readers.test.ts"
  - "tests/gate-table.test.ts"
  - "tests/run-generators.test.ts"
  - "scripts/lib/memory-scope.mjs"
  - "tests/memory-scope.test.ts"
  - "tests/gate.test.ts"
  - "tests/gate-together.test.ts"
  - "tests/handed-over.test.ts"
  - "tests/made-record.test.ts"
  - "scripts/heavy.mjs"
  - "scripts/lib/check-slots.mjs"
  - "scripts/lib/reviewed-tree.mjs"
  - "tests/heavy-guards.test.ts"
  - "tests/heavy-queue.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-794 — The gate takes throw-free and the long generators from the preparation, and an early red of the readers ends nothing

> **Filed 2026-12-31 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order after the count of the red rounds.

## Goal

A round that will be red says so early, or before it starts, and a round that is red for a missing row of a table keeps what is green.

## Why

Counted for 2026-12-31, 00:00 to 20:30: 28 of 106 rounds were red and cost 273,000 s of processor time. `throw-free` was red in three of them (45,000 s) and is among the last checks to end. `gate-readers` was a reason in four rounds (33,000 s), and an early red of it ends all other checks. Generated files that nobody had made again were the only reason of four rounds since 29 December, and one of the reasons of three more.

## Plan

1. Who prepares a round runs `throw-free` on the joined tree with the long generators. The gate takes that green result when nothing that the check reads changed since. Without one it starts `throw-free` first, and the other long checks wait for it.
2. An early red of `gate-readers` stays red to the end, but the other checks go on and keep their results. After the row is added the script chooses what reads the table and runs that again.
3. `gate-together.mjs` refuses to start when the changed paths ask for a long generator and there is no result for this joined tree. The message names the command, and there is no switch to go round it.
4. In the queue the preparation of a round goes before the runs of authors, after what a running gate waits for, and ends no run that has started (order of the coordinator, the same evening).

A place ends a round by hand once it knows that the repair touches a source of a package: PROTOCOL §9.2 says so, by a commit on main.

## Acceptance

- [ ] A test shows that the gate takes the prepared result of `throw-free` for the same tree, and not for one in which something that the check reads is different
- [ ] A test shows that without such a result `throw-free` starts first and the other long checks wait for it
- [ ] A test shows that after an early red of `gate-readers` the other checks run to their end, that the gate is red, and that the next one runs only what reads the table
- [ ] A test shows that `gate-together.mjs` refuses without the result of a long generator that the paths ask for, and names the command
- [ ] A test shows the order of the queue: a landing, the preparation of a round, the run of an author

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
