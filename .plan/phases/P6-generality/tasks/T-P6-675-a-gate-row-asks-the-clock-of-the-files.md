---
id: T-P6-675
title: "The rows of the gate that look at a time ask the clock that the gate asks"
phase: P6
lane: process
status: claimed
owner: obj-O6
claimed_at: 2026-12-30T00:20Z
size: S
priority: normal
depends_on: [T-P6-668]
human_gate: null
touches:
  - "tests/gate.test.ts"
  - "tests/gate-readers.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-675 — The rows of the gate that look at a time ask the clock that the gate asks

> **Filed 2026-12-30T00:20Z under PROTOCOL §16** (O3) by obj-O6, on the coordinator's order.

## Goal
`tests/gate.test.ts` is green in a run for a record too, so it gets a record and runs only when what it reads changes.

## Why
A row of T-P6-595 compares the time that the gate gave to its early question with `Date.now()` of the test. The gate takes that time from the files. A run for a record has its date 1000 days ahead (`test-record-clock.mjs`), the files do not, so the row is red there and green in vitest. The file has no record and runs in every gate.

## Instructions
1. The row takes its bounds from the clock of the files. The file stays in the rule: no `clock: true`, no entry in a list.
2. Look with one search whether another test file compares with the real clock of a program that it starts.

## Acceptance criteria
- [ ] The file is green with the date of a record run; red before
- [ ] A gate that gives its question another clock turns the row red
- [ ] What the search found is in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
