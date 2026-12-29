---
id: T-P6-600
title: "An interrupted run answers when all that it was told to end has ended, not only its first process"
phase: P6
lane: process
status: claimed
owner: obj-O3-rev-409
claimed_at: 2026-12-29T04:20Z
size: S
priority: critical-path
depends_on: [T-P6-589]
human_gate: null
touches:
  - "scripts/lib/memory-scope.mjs"
  - "scripts/lib/test-record.mjs"
  - "tests/test-reuse.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-600 — An interrupted run answers when all that it was told to end has ended

> **Filed 2026-12-29T04:20Z under PROTOCOL §16** (O3) by obj-O3-rev-409, on the coordinator's order. Owner: obj-O3-rev-409. Reviewer: ab8aa09ce4c03d8c2. Follows T-P6-479 (008f2e0a2).

## Goal
`finished` in `scripts/lib/test-record.mjs` answers after an interrupt or a limit only when every process of the tree that it ended has ended.

## Why
The row "a run that is interrupted has ended when the answer comes" was red once in 659 tests. Two faults, one in the code and one in the row:
1. **The code.** Node waits for the command only. The worker of vitest is below it, and was told to end, but nobody waited for that. In 145 trials it still lived 5 times when the answer came, up to 167 ms with 600 MiB of memory. It runs no code of its own any more, but holds its memory and can finish a call it is in.
2. **The row.** It asks that the number of the worker is gone. A process that has ended keeps it until its parent collects it, and here that is systemd, since the first parent is dead. In 60 repeats of the row this happened once.

## Instructions
1. `killTree` returns the processes it told to end, each with its start, so that a number given again is not waited for.
2. `finished` waits for them, at most as long as for the output that something else holds (5 s): an interrupted check must end.
3. The row asks whether the worker has ended, not whether it was collected.

## Acceptance criteria
- [ ] A row that is red on the old code each time, without a race: a process below the command dies later, and the answer comes after it
- [ ] Rows: another program with the same number is not waited for; what does not end is not waited for without end
- [ ] The trials under load again: no process lives when the answer comes
- [ ] No deliberate mistake in the code that ends processes outside the closed box
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
