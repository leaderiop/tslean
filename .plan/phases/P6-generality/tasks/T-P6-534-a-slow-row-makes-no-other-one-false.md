---
id: T-P6-534
title: "A row that ran into its time limit makes no later row of a-defect-is-loud false"
phase: P6
lane: process
status: claimed
owner: obj-O2
claimed_at: 2026-12-28T17:15Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/a-defect-is-loud.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-534 — A slow row makes no other one false

> **Filed 2026-12-28T17:15Z under PROTOCOL §16** by obj-O2, on the coordinator's order, a slice of O3. Two of the red rows in the full check of 41d47a934.

## Goal
A row of `a-defect-is-loud.test.ts` that runs out of time is red alone, and the slowest row does no work that it does not need.

## Why
- "analyze, whose analysis goes on", for more declarations than allowed, ran into its 60 s. Vitest starts the next row then, while the command of the first one still runs in the same process. Its end takes the planted error and the watched console away in the middle of the next row, whose text was then another one: "ts-lean internal error: TypeError: planted".
- The row analyzes 21 functions and looks for a counterexample of each. It needs 21 declarations and the entry of one function in the report. Alone at low weight it takes 5 to 6 s.

## Instructions
1. After each row, wait for the command that it started, with a time of its own.
2. One function with a counterexample is enough; the others have none.

## Acceptance criteria
- [ ] With a limit that the first row cannot meet, the row after it is green (tried by hand, both ways)
- [ ] The rows expect what they expected
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
