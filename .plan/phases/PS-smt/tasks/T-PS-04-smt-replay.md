---
id: T-PS-04
title: "Counterexample reification and replay on real TS"
phase: PS
lane: smt
status: claimed
owner: omp-lean-p1-04
claimed_at: 2026-09-28T08:18:52Z
size: M
priority: normal
depends_on: [T-PS-03, T-P4-04]
human_gate: null
touches:
  - "packages/smt/src/reify.ts"
  - "packages/smt/test/reify.test.ts"
kpis: [TSL-S8]
adrs: [ADR-EL-015]
evidence: [EV-13]
---

# T-PS-04 — Counterexample reification and replay on real TS

> **Status:** `todo` · **Size:** M · **Lane:** smt · **Priority:** normal
> **Depends on:** [T-PS-03](T-PS-03-smt-planner.md), [T-P4-04](../../P4-drt/tasks/T-P4-04-ts-runner.md)
> **Unblocks:** [T-PS-07](T-PS-07-claim-levels.md), [T-PS-08](T-PS-08-analyze-cli.md)

## Goal

A Z3 model becomes a tsl-value input, is replayed through the DRT TS runner (and the Lean oracle when available), and only a **confirmed** counterexample (the real TS violates the ensures, or the Lean model fails) is reported as REFUTED. Unconfirmed ones are logged as encoder bugs.

## Why

The encoder is unverified. TSL-S8 (0 unconfirmed claims) makes an SMT answer evidence only after replay (doc 11 risks).

## Read first

- `packages/drt/src/tsrunner.ts`
- `packages/tsir/src/value.ts`

## Deliverables

- `reify.ts` + tests (the EV-13a counterexample replays and confirms)

## Instructions

1. Record both the SMT model and the replay results in the evidence JSON.

## Acceptance criteria

- [ ] `pnpm vitest run packages/smt/test/reify.test.ts` passes
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Z3 may assign values outside the TS type (e.g. an unconstrained enum index). Constrain encodings to valid values, and treat a failed decode as an encoder bug.

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
