---
id: T-P8-01
title: "Research memo: Tier-2 heap model options"
phase: P8
lane: lean
status: review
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

> **Status:** `review` · **Size:** M · **Lane:** lean · **Priority:** normal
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

- [x] the memo exists, with a recommendation and effort ranges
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

### 2026-12-26T16:44Z · wf196-impl-T-P8-01 · in-progress → review
- Did: `.plan/reports/P8-heap-memo.md` and its Lean experiments in `.plan/reports/P8-heap-memo/`. Recommendation: the typed heap of ADR-EL-020, one store per class in a record, one counter, a sealed tree map as the store, a border theorem that names its hypothesis that the parts are different objects. No separation logic now.
- The border theorem was tested first on a nested object, as the amendment asks, then on a `Map` of objects: both proved.
- Instruction 1: 15 of 286 refused declarations of the scored libraries have a `TSL-E3xx` code, and none of them needs a heap; 129 of 525 need one behind an earlier refusal (memo section 2).
- Acceptance:
  - the memo has a recommendation (section 1) and effort ranges (section 6): read, no command.
  - `pnpm check` exits 0: deferred to the sentinel (§9.2). Not run; the box stays open.
- Commands:
  - the block of memo section 9 without its last line, from an empty work directory → exit 0; no `sorry`; `#print axioms` shows only `propext`, `Classical.choice`, `Quot.sound`
  - `python3 .plan/reports/P8-heap-memo/scale.py <dir>` → all 36 programs proved, the times of section 4
  - a Node script with the same programs → the answers the theorems state
  - `node scripts/check-plan.mjs` → exit 0
  - `node scripts/check-plan.mjs --touches-diff T-P8-01` → exit 0
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → exit 0
  - `npx vitest run tests/check-plan.test.ts tests/suite-record.test.ts` → exit 0
- Not applicable: package suites, generators and implementer mutations (no source, generator input or guard changed). In place of a mutant, `shared_parts` and `open_heap` prove that the two main hypotheses cannot be dropped.
- Deviations: `touches` was extended by the experiment directory (plan commit 223c82d75). The same commit put what the memo found into T-P8-02, T-P12-01, T-P12-02 and T-P12-03, because each is a condition for their work.
- No accepted program changes. No CCR: `spec/` is untouched. ADR-EL-020 lists two clauses of the heap invariant and needs a third; T-P12-02 carries it.
- Baseline-only: not known, no full check was run.
- Next: T-P8-02.
