---
id: T-P9-22
title: "A second corpus of application code: a count over 100 repositories, one NestJS service, one React logic layer, one command-line tool"
phase: P9
lane: evidence
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P6-332]
human_gate: null
touches:
  - "scripts/tsl-census-applications.mjs"
  - ".reports/tsl/census/applications/**"
  - ".plan/reports/P9-application-corpus.md"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P9-22 — A second corpus of application code: a count over 100 repositories, one NestJS service, one React logic layer, one command-line tool

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
We know how common each refused feature is in ordinary projects, and three of them are measured in full.

## Why
The scored corpus is three pure libraries, and zod is 55 % of it. Until this exists the score is not called "TypeScript coverage" (D-32).

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 7.3 and 8.3
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered


## Instructions
1. Follow the selection design of the study's file 8: criteria first, committed before any repository is looked at.
2. The census is static and commits counts, not foreign source. Record licences; vendor only the three projects, and only where the licence allows it.
3. Compare the order of P10 to P15 with the counts, and propose changes by a plan commit.

## Acceptance criteria
- [ ] the criteria are committed before the list
- [ ] a ranking with counts per feature, beside the one of the scored corpus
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
