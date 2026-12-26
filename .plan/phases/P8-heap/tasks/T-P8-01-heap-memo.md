---
id: T-P8-01
title: "Research memo: Tier-2 heap model options"
phase: P8
lane: lean
status: claimed
owner: wf196-impl-T-P8-01
claimed_at: 2026-12-26T16:13:59Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - ".plan/reports/P8-heap-memo.md"
  - ".plan/reports/P8-heap-memo/**"
kpis: []
adrs: []
evidence: []
---

# T-P8-01 — Research memo: Tier-2 heap model options

> **Status:** `claimed` · **Size:** M · **Lane:** lean · **Priority:** normal
> **Depends on:** nothing (see the last log entry)
> **Unblocks:** [T-P8-02](T-P8-02-heap-prototype.md)

## Goal

A memo compares heap-model options for ts-lean: a `StateT Heap` explicit-reference model with frame lemmas; separation-logic frameworks available in Lean 4; Aeneas's separation-logic direction; Strata Laurel's heap parameterization; Gillian-JS/JaVerT as a JS precedent. It gives proof-effort estimates and a recommendation.

## Why

Refusals from P3 bound TSL-C3 on real code. This is the path to the next coverage tier, and it needs research before planning.

## Read first

- [07 §3 Tier 2](../../../../.research/07-aeneas-for-typescript.md)
- Aeneas README (separation logic plans)
- Strata `Laurel` heap passes
- the P3 refusal statistics from the census

## Deliverables

- the memo

## Instructions

1. Quantify: how many census refusals are TSL-E3xx (heap-related)?

## Acceptance criteria

- [ ] the memo exists, with a recommendation and effort ranges
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- Implementation

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` −= T-P3-EXIT: that exit waits for the deferred mutation runs (D-21), and every P3 task this memo reads is done. `priority` critical-path: P12 waits for it.
- The go decision is taken (D-31, H-20): a heap per type that needs it, never for all code. The memo compares how, not whether. Start from report sections 3.1 and 4.2 and the study's notes on mutation, and test the border theorem on a nested object first.
