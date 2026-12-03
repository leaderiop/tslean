---
id: T-P2-104
title: "Per-test time budget guard in pnpm check for the in-process tests of tsir, front and translate"
phase: P2
lane: process
status: in-progress
owner: wf39-impl-T-P2-104
claimed_at: 2026-12-03T08:55:11Z
size: S
priority: normal
depends_on: [T-P2-102]
human_gate: null
touches:
  - "scripts/check-steps/68-test-time-budget.mjs"
  - "scripts/test-time-budgets.json"
  - "tests/test-time-budget.test.ts"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-282
---

# T-P2-104 — Per-test time budget guard

> **Status:** `todo` · **Size:** S · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clause 13. **§7 exception (a):** the diff touches `scripts/**`, so this is a solo merge with the implementer's one full check.

## Goal

`pnpm check` fails when an in-process test of tsir, front or translate exceeds its time budget, with budgets taken from the T-P2-102 table.

## Why

Mutation cost is paid per covering test: one slow test multiplies across thousands of mutants. A budget stops the cost from regrowing silently after T-P2-103..106 cut it. Tests are never dropped or sampled to meet a budget.

## Read first

- T-P2-102's table; `scripts/check-steps/README.md`; vitest's JSON reporter (per-test `duration`).

## Deliverables

- `scripts/check-steps/68-test-time-budget.mjs`: reads the per-test durations of the in-process suites, compares them with `scripts/test-time-budgets.json`, fails on an excess (with a margin and a load-average note, so a loaded machine does not fail it spuriously: re-run the offending test alone once, §11.10).
- `scripts/test-time-budgets.json`: budgets from the T-P2-102 table, with the source cited.
- `tests/test-time-budget.test.ts`.

## Acceptance criteria

- [ ] the check fails when a test exceeds its budget (test with a fixture duration report)
- [ ] budgets come from the T-P2-102 table (cited in the JSON file)
- [ ] `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 68-test-time-budget` exits 0 on the branch
- [ ] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Out of scope

- Speeding tests up (T-P2-103, T-P2-105, T-P2-106).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-104"; record D-15.
