---
id: T-P9-20
title: "Extraction takes 1.5 to 1.8 s against a target of 250 ms, and about 2.2 to 2.5 s for 1,000 lines on qadi"
phase: P9
lane: front
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P6-332]
human_gate: null
touches:
  - "packages/front/src/extract.ts"
  - "packages/front/src/tsapi.ts"
  - "scripts/bench-front.mjs"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P9-20 — Extraction takes 1.5 to 1.8 s against a target of 250 ms, and about 2.2 to 2.5 s for 1,000 lines on qadi

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The time grows with the changed code, not with the project, and the target of the KPI is met or replaced by a measured one.

## Why
100,000 lines would need about 4 minutes (inference). `bench/front.json` is from 29 November.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.5 row 15
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/extract.ts`
- `packages/front/src/tsapi.ts`

## Instructions
1. Measure first: where the time goes on the corpus, tempo and qadi. Publish the profile before any change.
2. Batch the calls to the checker, cache by source text, and run modules in parallel if the profile asks for it.
3. The output stays byte-identical.

## Acceptance criteria
- [ ] bench numbers before and after, on one machine, with the load stated
- [ ] TSIR goldens do not change
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
