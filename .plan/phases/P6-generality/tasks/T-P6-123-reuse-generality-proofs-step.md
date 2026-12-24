---
id: T-P6-123
title: "Check-step 89 declares its inputs, so a green result is reused"
phase: P6
lane: process
status: in-progress
owner: wf142-impl-T-P6-123
claimed_at: 2026-12-24T14:13Z
size: S
priority: normal
depends_on: [T-P6-118, T-P6-03b]
human_gate: null
touches:
  - "scripts/check-steps/89-generality-proofs.mjs"
  - "tests/step-record.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-123 — Check-step 89 declares its inputs, so a green result is reused

> **Filed by wf138-impl-T-P6-118.** T-P6-118 names seven steps; the seventh, 89-generality-proofs, is in the touches of T-P6-03b (claimed), so T-P6-118 did not edit it (PROTOCOL §6 step 3(c)).

## Goal
In a local full check, step 89 reuses its last green result when every input it reads is unchanged.

## Why
Step 89 took 59 s in the full check of wf136-train-4 and 24 s alone. T-P6-03b adds a second library to it.

## Read first
- `scripts/check-steps/README.md`, "A step that is not repeated"; `scripts/lib/step-record.mjs`; `scripts/check-steps/88-census-generality-fresh.mjs`

## Instructions
1. Export `inputs` from the step. The system-call trace of T-P6-118 gives, for library A: `TS_LEAN_FILES`, `TSLEAN_FILES`, `fixtures/generality`, `PROOF_ROOT`, both optional lists, and the tool `lean`. Trace the step again when T-P6-03b is on `main`: library B may read more.
2. Add the step to the list `DECLARING` of `tests/step-record.test.ts`.

## Acceptance criteria
- [ ] `npx vitest run tests/step-record.test.ts` → exit 0
- [ ] A hand-made fault in a proof and one in a library source are each found after a green record
- [ ] `node scripts/check-plan.mjs` exits 0
- [ ] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- An input left out hides a failure: when in doubt, declare the directory.

## Out of scope
- Any other step.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
