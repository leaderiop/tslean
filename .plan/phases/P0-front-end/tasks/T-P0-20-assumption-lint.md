---
id: T-P0-20
title: "Assumption-completeness lint (TSL-S4)"
phase: P0
lane: front
status: claimed
owner: omp-lean-p1-04
claimed_at: 2026-09-27T23:49:27Z
size: S
priority: normal
depends_on: [T-P0-10]
human_gate: null
touches:
  - "scripts/check-assumptions.mjs"
  - "scripts/check-steps/73-assumptions.mjs"
  - "packages/front/test/assumption-lint.test.ts"
kpis: [TSL-S4]
adrs: [ADR-EL-006]
evidence: []
---

# T-P0-20 — Assumption-completeness lint (TSL-S4)

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-10](T-P0-10-effects-trust.md)
> **Unblocks:** [T-P0-EXIT](T-P0-EXIT-p0-exit.md)

## Goal

An independent **syntactic** scan of every extracted file (casts, `!`, `any`-typed declarations, `@ts-ignore`/`@ts-expect-error`, JSON.parse, external calls) must find each occurrence as an `Assumption` in the TSIR. Any unmatched occurrence fails `pnpm check`.

## Why

TSL-S4 (0 undeclared assumptions) is a hard gate from P0 in `.research/09`, but no task measured it (review, gate consistency). A second, independent detector is what makes the count trustworthy.

## Read first

- `.research/09-kpis.md` TSL-S4
- `packages/front/src/trust.ts`

## Deliverables

- the lint + step + tests

## Instructions

1. Use the TS 7 **parser** only (no checker), so the lint doesn't share code paths with `trust.ts`.

## Acceptance criteria

- [ ] the step passes on the corpus
- [ ] removing one assumption from a TSIR golden (scratch) makes it fail
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- The report-side register (T-P2-10)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
