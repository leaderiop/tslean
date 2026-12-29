---
id: T-P6-613
title: "A change of the front end, the TSIR or the translator asks for the census of the foreign projects"
phase: P6
lane: process
status: in-progress
owner: obj-O7
claimed_at: 2026-12-29T09:17Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/lib/gate-rules.mjs"
  - "tests/gate-table.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-613 — The foreign census is asked for by the code

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7 (objective O7) on the coordinator's order.

## Goal
The gate runs `generality-census` (step 88: the committed census of the foreign projects is what the pipeline gives now) also for a change of `packages/front/src`, `packages/tsir/src` or `packages/translate/src`.

## Why
The table asks for it only when the foreign projects, their census or the scripts of the census change. A change of the code that accepts or refuses another declaration there lands with an old census, and the sentinel finds it after the merge. The proofs of the same projects are asked for by the front end and the translator since T-P6-494.

## Instructions
1. Add the three folders to the row. It takes 103 s, and 140 s under load.
2. A row in `tests/gate-table.test.ts`.

## Acceptance criteria
- [ ] A row: each of the three folders asks for `88-census-generality-fresh`; a document and a test of the front end do not.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
