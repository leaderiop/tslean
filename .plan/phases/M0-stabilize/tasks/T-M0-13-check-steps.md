---
id: T-M0-13
title: "Modular check runner: auto-discovered check steps"
phase: M0
lane: process
status: in-progress
owner: codex-a
claimed_at: 2026-09-26T07:13:23Z
size: M
priority: critical-path
depends_on: [T-M0-01]
human_gate: null
touches:
  - "scripts/run-check.mjs"
  - "scripts/check-steps/**"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-091
---

# T-M0-13 — Modular check runner: auto-discovered check steps

> **Status:** `in-progress` · **Size:** M · **Lane:** process · **Priority:** critical-path
> **Depends on:** [T-M0-01](T-M0-01-baseline-and-freeze.md)
> **Unblocks:** [T-M0-04](T-M0-04-fixture-typecheck-gate.md), [T-M0-11](T-M0-11-workspace-skeleton.md), [T-M0-12](T-M0-12-plan-lint.md), [T-P1-01](../../P1-lean-core/tasks/T-P1-01-lake-setup.md), [T-M0-15](T-M0-15-idiom-freeze-ratchet.md), [T-M0-16](T-M0-16-planned-gates.md)

## Goal

`scripts/run-check.mjs` runs its existing hand-ordered legacy chain, then auto-discovers `scripts/check-steps/NN-<slug>.mjs` modules in numeric order (each exports `{ title, run() }`), so later tasks add a gate by adding **one new file** instead of editing the shared runner.

## Why

Review B4: 12 tasks edited `scripts/run-check.mjs`, which made parallel lanes mutually exclusive under PROTOCOL §3.4. A step directory removes the hotspot.

## Read first

- `scripts/run-check.mjs` (STATIC_PRE, EARLY_STEPS, TAIL)
- [CONVENTIONS › check steps](../../../CONVENTIONS.md)

## Deliverables

- the discovery loop in run-check (bands: 10–19 static, 40–49 Lean prep, 50–59 Lean builds, 60–69 package typecheck/tests, 70–79 front-end/TSIR, 80–89 DRT/SMT, 90–99 reports)
- a README comment in `scripts/check-steps/` explaining the bands
- a DoD note + CCR row

## Instructions

1. Keep the legacy chain byte-for-byte in behaviour. The new steps run after it, except the static band (10–19), which runs first.

## Acceptance criteria

- [ ] `pnpm check` exits 0, with output identical to before plus a 'check-steps: 0 modules' line
- [ ] a scratch module `scripts/check-steps/99-scratch.mjs` that exits 1 makes `pnpm check` fail (describe it; delete it)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Step modules must be idempotent, and must not write tracked files.

## Out of scope

- Converting legacy steps into modules (not needed)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
