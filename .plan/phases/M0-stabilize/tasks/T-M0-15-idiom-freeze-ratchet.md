---
id: T-M0-15
title: "Idiom-freeze ratchet (evidence for ADR-EL-001)"
phase: M0
lane: legacy
status: claimed
owner: omp-lean-p1-04
claimed_at: 2026-09-27T06:20:43Z
size: S
priority: normal
depends_on: [T-M0-13, T-M0-01]
human_gate: null
touches:
  - "scripts/check-steps/13-idiom-freeze.mjs"
  - "scripts/idiom-freeze-baseline.json"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-113
---

# T-M0-15 — Idiom-freeze ratchet (evidence for ADR-EL-001)

> **Status:** `todo` · **Size:** S · **Lane:** legacy · **Priority:** normal
> **Depends on:** [T-M0-13](T-M0-13-check-steps.md), [T-M0-01](T-M0-01-baseline-and-freeze.md)
> **Unblocks:** [T-M0-EXIT](T-M0-EXIT-m0-exit.md)

## Goal

A check step fails if the legacy pipeline grows past the frozen baseline: SUB-R rule count, `src/extract.ts` line count, or the set of legacy `E0NN` codes. The baseline file lists the frozen values.

## Why

ADR-EL-001 freezes idiom rounds. Without enforcement it's a wish, and the evidence shows the growth pattern continues by default (the working tree added 266 lines during research; 08 P-11).

## Read first

- `spec/subset/002-supported-subset-v1.md`
- `src/extract.ts`
- `.plan/reports/M0-baseline.md`

## Deliverables

- the step + baseline + a DoD row + CCR row

## Instructions

1. Soundness fixes (T-M0-06/07/08) may change these numbers. They update the baseline file **in the same commit**, with a reason in the commit message.

## Acceptance criteria

- [ ] `pnpm check` passes
- [ ] adding a dummy SUB-R row (scratch) makes the step fail
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
