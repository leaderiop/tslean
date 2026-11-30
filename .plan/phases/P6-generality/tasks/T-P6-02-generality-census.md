---
id: T-P6-02
title: "Generality census and construct-gap ranking"
phase: P6
lane: front
status: in-progress
owner: wf9-impl-T-P6-02
claimed_at: 2026-11-30T04:55:35Z
size: M
priority: normal
depends_on: [T-P6-01, T-P2-12]
human_gate: null
touches:
  - "scripts/tsl-census.mjs"
  - "scripts/tsl-census-generality.mjs"
  - "scripts/lib/census-generality.mjs"
  - "tests/census-generality.test.ts"
  - ".reports/tsl/census/generality/**"
  - ".plan/phases/P6-generality/tasks/*"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
---

# T-P6-02 — Generality census and construct-gap ranking

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-01](T-P6-01-generality-select.md), [T-P2-12](../../P2-translator/tasks/T-P2-12-census-e2e-bdd.md)
> **Unblocks:** [T-P6-03a](T-P6-03a-generality-proofs-a.md), [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-03c](T-P6-03c-generality-proofs-c.md)

## Goal

`tsl-census.mjs --corpus generality` reports per-library extraction/translation rates and a ranking of refusal codes. The top-10 **construct** gaps each become a new, properly specified task in this phase (next free ids, from T-P6-04 upward).

## Why

Data-driven prioritization replaces guesswork. The ranking shows which language constructs matter across real code (the P6 exit needs TSL-C3 ≥ 60 %).

## Read first

- the census outputs
- [CONVENTIONS §5 codes](../../../CONVENTIONS.md)

## Deliverables

- the census report
- new task files for the top gaps (next free ids, full template)

## Instructions

1. Group refusals by code, then by construct. An idiom-shaped gap (one library's pattern) is **not** a task, per ADR-EL-001.
2. Append every new gap-task id to T-P6-EXIT's `depends_on` in the same commit.

## Acceptance criteria

- [ ] the report exists and is deterministic
- [ ] the new tasks pass `check-plan.mjs`
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- Implementing the gaps (the new tasks)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
