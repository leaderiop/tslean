---
id: T-P6-784
title: "The test of the plan step makes a small plan instead of three copies of the real one"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-31T15:35Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "tests/check-step-10-adapter.test.ts"
  - "tests/gate-table.test.ts"
  - "scripts/lib/gate-rules.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-784 — The test of the plan step makes a small plan instead of three copies of the real one

> **Filed 2026-12-31 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order.

## Goal

`tests/check-step-10-adapter.test.ts` does not come near its limit on a loaded machine, and every row keeps its meaning.

## Why

On 2026-12-31 its `beforeAll` passed 120 s twice, only from load: at 15:30 in the plan check of main, which stopped the watcher of main, and in a hold of landing place 1. Alone the whole file takes 24 to 64 s. The setup copies `.plan`, `.tasks` and `scripts` (1,970 files) three times, and the rows then check that whole plan again and again.

No row asks about the real plan. They ask what the adapter and the step do with a plan that passes, one that the loader rejects and one whose tracker is stale.

## Plan

1. A plan of a few files, written by the test, with the real `scripts/check-plan.mjs` on it. Its modules are linked, not copied.
2. The file then reads neither the plan nor the folder of the scripts, so it leaves the lists of `scripts/lib/gate-rules.mjs` that say so, and the plan check of main no longer runs it.
3. The limit is not raised.

## Acceptance

- [ ] Processes, files copied and processor time, before and after
- [ ] Every row is still there, and still red for the fault it is about
- [ ] No list names the file for something it no longer reads; `gate-readers` green

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
