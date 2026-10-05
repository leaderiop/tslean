---
id: T-TRK-17
title: "CCR reservations are unique but order-free: check-plan no longer forces independent tasks to merge in CCR order"
phase: TRK
lane: process
status: claimed
owner: impl-T-TRK-17
claimed_at: 2026-10-05
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/check-plan.mjs"
  - "tests/check-plan.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T18]
fulfils: []
relates: [T-TRK-01, T-TRK-12, T-RUN-03, T-CHK-12, T-VAL-05, T-BLT-05, T-FLOW-07]
---

# T-TRK-17 — CCR reservations are unique but order-free

> **Filed 2026-10-05 under PROTOCOL §6.5 as an urgent hotfix** (`[impl-T-TRK-17]`) and claimed in the same commit. It blocks several in-flight reviews.
>
> **Checked first, per §6.5:** open tasks listing the same files are T-TRK-10 (check-plan.mjs, its test, PROTOCOL), T-TRK-12 (PROTOCOL) and T-BLT-09 (check-plan.mjs, PROTOCOL). V8 demanded an order; the hotfix goes first, so each of those three gained `depends_on: T-TRK-17`.

## Goal
`scripts/check-plan.mjs` rejects an invalid or duplicated CCR reservation but no longer requires a reservation to exceed the `spec/README.md` register high-water mark, for any task status.

## Why
Independent tasks reserve CCR numbers at claim time and merge in arbitrary order. The old rule (`number <= ccrHighWater && !registered && status not in-flight`) failed `CCR-EL-199 is not above the register high-water CCR-EL-201` as soon as a later number was registered first and the earlier task was no longer in an in-flight status. `spec/scripts/check-ccr.mjs` only checks citation coverage in both directions, never register order, so an out-of-order register is sound.

## Findings addressed
- T18.

## Decision
- D-01.

## Deliverables
- `checkCcr`: drop the high-water branch and the `PENDING_CCR_OK` set; keep shape and duplicate checks (across `.plan` and `.tasks`).
- `.plan/PROTOCOL.md` §5 CCR row: state that reservation is order-free (unique; register order is the merge order).
- `tests/check-plan.test.ts`: out-of-order scenarios; mutation proof.

## Acceptance criteria
- [ ] `pnpm vitest run tests/check-plan.test.ts` passes; mutations fail it
- [ ] `node scripts/check-plan.mjs --check-trackers` exits 0
- [ ] `pnpm check` exits 0 (three known failures only)

## Out of scope
- Any change to `spec/scripts/check-ccr.mjs` or the register format.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
