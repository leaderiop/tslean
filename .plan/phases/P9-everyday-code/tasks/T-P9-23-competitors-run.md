---
id: T-P9-23
title: "Run LemmaScript, Thales, TLA-ts and Ariadne on the same programs as ts-lean"
phase: P9
lane: evidence
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-332]
human_gate: null
touches:
  - ".plan/reports/P9-competitors.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P9-23 — Run LemmaScript, Thales, TLA-ts and Ariadne on the same programs as ts-lean

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
What the report says about the other tools is tested, not read.

## Why
Every statement about them comes from their documentation. Six TypeScript verifiers appeared between March and October 2026.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 3.3 and 8.4
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered


## Instructions
1. Take 40 programs: 20 of everyday code, 20 of the unsound suite. For each tool: accepted, refused, proved, wrong.
2. Install each tool in its own container, with no access to this repository.
3. TScert is not run and not read by an agent: its licence is "NON-AI MIT", and the owner has not cleared it (D-31). Ariadne has no licence file: read no more than its README; run it only if that is allowed. Copy no code.

## Acceptance criteria
- [ ] one table with versions, commands and outputs
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
