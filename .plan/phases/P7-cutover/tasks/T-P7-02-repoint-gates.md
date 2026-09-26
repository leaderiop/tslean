---
id: T-P7-02
title: "Re-point DoD gates to `ts-lean`; retire legacy gates"
phase: P7
lane: process
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: [T-P7-01]
human_gate: null
touches:
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
  - "package.json"
  - "scripts/check-steps/**"
  - ".github/workflows/check.yml"
kpis: []
adrs: []
evidence: []
---

# T-P7-02 — Re-point DoD gates to `ts-lean`; retire legacy gates

> **Status:** `todo` · **Size:** M · **Lane:** process · **Priority:** critical-path
> **Depends on:** [T-P7-01](T-P7-01-cutover-readiness.md)
> **Unblocks:** [T-P7-03](T-P7-03-delete-legacy.md)

## Goal

`pnpm check` runs only new-pipeline gates (typecheck, TSIR goldens, corpus Lean, proofs, axioms, DRT PR profile, report claims, plan lint, spec gates). Every legacy gate row in the DoD is withdrawn with a pointer to its replacement.

## Why

The DoD must describe what actually runs (the harness: 'a gate that is described but not executed is worse than no gate').

## Read first

- `spec/process/definitions-of-done.md` merge-gate table
- `scripts/run-check.mjs`

## Deliverables

- the updated runner + DoD + a CCR row

## Instructions

1. Keep the DoD table and the runner in 1:1 correspondence (the planned `check-dod-table` gate, if it exists by then).

## Acceptance criteria

- [ ] `pnpm check` exits 0 with no legacy step
- [ ] the DoD table lists exactly the executed gates
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- Deleting files (T-P7-03)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
