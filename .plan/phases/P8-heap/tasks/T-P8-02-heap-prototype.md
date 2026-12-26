---
id: T-P8-02
title: "Prototype: verify three refused aliasing examples"
phase: P8
lane: lean
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P8-01]
human_gate: null
touches:
  - "lean/TsLean/Heap/**"
  - ".plan/reports/P8-heap-prototype.md"
kpis: []
adrs: []
evidence: []
---

# T-P8-02 — Prototype: verify three refused aliasing examples

> **Status:** `todo` · **Size:** L · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-P8-01](T-P8-01-heap-memo.md)
> **Unblocks:** [T-P8-EXIT](T-P8-EXIT-p8-exit.md)

## Goal

Three negative fixtures from `fixtures/ownership/negative` are hand-translated into the recommended heap model, and a meaningful property of each is proved, with the effort measured.

## Why

It measures the real proof cost before committing to Tier 2 (R-6).

## Read first

- the P8-01 memo
- `fixtures/ownership/negative/*`

## Deliverables

- the prototype Lean files (out of the default build, or behind an option) + a report

## Instructions

1. —

## Acceptance criteria

- [ ] the three proofs build with the standard axioms only
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- The translator changes

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `priority` critical-path: T-P12-02 waits for it. Include one nested class and one `Map` of objects: the flat case already passed in the study.

### 2026-12-26T16:39Z · wf196-impl-T-P8-01 · plan amendment (PROTOCOL §6.3)
- From the memo of T-P8-01 (`.plan/reports/P8-heap-memo.md`, on `main` when that task is done).
- Take E300 (array of objects), E307 (write before a `throw`) and E313-local-builder-vanishes (a `Map` of shared arrays): between them they need every rule of the memo. The nested class and the `Map` of objects are already proved there; start from its `Core.lean`.
- Stop rule and measures: memo section 7.
