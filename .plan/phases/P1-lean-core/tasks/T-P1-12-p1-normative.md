---
id: T-P1-12
title: "Normative layer for P1 ADRs"
phase: P1
lane: lean
status: claimed
owner: omp-lean-p1-07
claimed_at: 2026-09-27T04:37:10Z
size: S
priority: normal
depends_on: [T-P1-06, T-P1-08, T-P1-09]
human_gate: null
touches:
  - "spec/behaviors/*.md"
  - "spec/behaviors/index.yaml"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-007, ADR-EL-008, ADR-EL-009, ADR-EL-011]
evidence: []
ccr: CCR-EL-108
---

# T-P1-12 — Normative layer for P1 ADRs

> **Status:** `todo` · **Size:** S · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-P1-06](T-P1-06-jsstring.md), [T-P1-08](T-P1-08-map-set-math-object.md), [T-P1-09](T-P1-09-spec-facade.md)
> **Unblocks:** [T-P1-EXIT](T-P1-EXIT-p1-exit.md)

## Goal

ADR-EL-007/008/009/011 have BEH/INV entries (e.g. INV 'every JsNum grid row agrees with Node', enforced by step 49) and traceability rows. They have no user-visible CLI scenario, so they're accepted with the qualification 'library-level; scenarios arrive with the translator (P2)' (template T-5).

## Why

Harness CC-P3 (review I6).

## Read first

- `.harness/20-appendices/templates.md` T-3, T-4, T-5

## Deliverables

- the entries + a CCR row

## Instructions

1. Allocate ids contiguously from the high-water mark.

## Acceptance criteria

- [ ] spec gates exit 0
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- The flips (T-P1-EXIT)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
