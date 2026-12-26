---
id: T-P13-04
title: "zod's `getParsedType` and the parse core, end to end"
phase: P13
lane: evidence
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P13-02, T-P12-05]
human_gate: null
touches:
  - "proof/TsLeanProofs/ZodCore.lean"
  - ".plan/reports/P13-zod-core.md"
  - "packages/cli/test/zod-parse-core.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P13-04 — zod's `getParsedType` and the parse core, end to end

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
`getParsedType` equals Node, and what still stops `ZodType.safeParse` is listed.

## Why
The waiver H-19 lapses when a core declaration extracts; then at least 3 proven zod properties are owed.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 5.1, phase 6
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered


## Instructions
1. Measure the core table of D-13 §6 again.
2. State and prove at least 3 properties if it extracts, or name each remaining cause and its task (async: P14).

## Acceptance criteria
- [ ] `getParsedType` equals Node on inputs of every kind
- [ ] the H-19 condition is evaluated in the report
- [ ] `npx vitest run packages/cli/test/zod-parse-core.test.ts` → exit 0, red before the change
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
