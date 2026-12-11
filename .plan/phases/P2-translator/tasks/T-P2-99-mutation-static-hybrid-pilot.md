---
id: T-P2-99
title: "Static and hybrid mutant pilot: Phase B on lean-tokens.ts, Phase C on one hybrid-heavy translate file, and the audit-cycle projection"
phase: P2
lane: process
status: in-progress
owner: wf45-impl-T-P2-99
claimed_at: 2026-12-11T11:14:00Z
size: M
priority: normal
depends_on: [T-P2-94, T-P2-96]
human_gate: null
touches:
  - ".reports/tsl/mutation-pilot/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-99 — Static and hybrid pilot

> **Status:** `in-progress` · **Size:** M · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clauses 8 and 12.

## Goal

A committed measurement table gives the real cost per mutant of the audit profile's Phase B (only-static) and Phase C (hybrid re-confirmation), every Phase A kill that Phase C reverses, and a full audit-cycle projection for tsir, front and translate under §14 load.

## Why

`ignoreStatic` is not a sound score definition (573 only-static translate mutants dropped; hybrid runtime-only activation can give false kills), so the audit profile (T-P2-100) adds Phases B and C. The T-P2-68/70 handoffs put a full non-`ignoreStatic` translate run at about 150 machine-hours; the staleness bound and exit binding (T-P2-108) and owner gate H-16 depend on a measured projection, not a guess.

## Read first

- D-15 Decision 8 and 12; T-P2-68's and T-P2-70's handoffs (static cost about 5.5 min per mutant, 6,827 static mutants).
- `scripts/mutation-enumerate.mjs` (T-P2-94), the seeded primitive (T-P2-96).

## Deliverables

- `.reports/tsl/mutation-pilot/README.md`: the measurement table (per phase and file: mutants, wall time, CPU time, cost per mutant, concurrency, sampled load), the list of Phase A kills reversed by Phase C (mutant keys), and the projection.
- `.reports/tsl/mutation-pilot/*.json`: the raw counts behind the table (canonical JSON; the full Stryker reports go to the ledger or `.tmp`, not here).

## Instructions

1. Phase B: run exactly the only-static mutants of `packages/translate/src/lean-tokens.ts` (224) with `ignoreStatic` off and a full reload, at full scope through the seeded primitive, under the §14 load guard.
2. Phase C: choose one hybrid-heavy translate file from the T-P2-94 counts; re-run every hybrid mutant that a Phase A (iterate) run reported Killed or Timeout, with full activation, at full scope through the seeded primitive. Report each reversal.
3. Project a full audit cycle (Phase A + B + C) for tsir, front and translate under §14 load at observed loads 20 to 70, in machine-hours and wall-days at one runner slot. State the assumptions.
4. If the projection shows the audit profile cannot run on this machine at all, say so in the handoff: that goes to the owner as H-16; no phase is dropped.

## Acceptance criteria

- [ ] a committed measurement table at `.reports/tsl/mutation-pilot/README.md` with Phase B and Phase C cost per mutant, and every reversed Phase A kill listed
- [ ] a full audit-cycle projection for tsir, front and translate under §14 load at observed load 20 to 70 (input to T-P2-108 and H-16), with the figures recorded in the handoff
- [ ] `git diff main...HEAD -- 'stryker.config.*' 'packages/*/src'` is empty
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Changing the profile table (T-P2-100); the cost-reduction fixes (T-P2-103..106).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-99"; record D-15.
