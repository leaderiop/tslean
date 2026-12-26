---
id: T-P6-309
title: "The 27 unsound TypeScript programs with 387 variants, and every S1 to S13 program, are a permanent test"
phase: P6
lane: evidence
status: in-progress
owner: wf194-impl-T-P6-309
claimed_at: 2026-12-26T12:31Z
size: L
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/unsound-programs.test.ts"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - "scripts/check-steps/89-unsound-programs.mjs"
  - "packages/translate/test/support/unsound-programs.ts"
  - "packages/translate/test/name-capture.test.ts"
  - "tests/step-record.test.ts"
  - "fixtures/README.md"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-416
---

# T-P6-309 — The 27 unsound TypeScript programs with 387 variants, and every S1 to S13 program, are a permanent test

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Each program is refused, faults, or gives Node's value, on every commit.

## Why
The false results of the study sit beside the classic unsound programs, not in them, and four of them appear only when other functions are added to the module (S2). Programs 9, 12, 13, 14, 15, 20 and 21 are safe today only because a feature is refused: each opens in the task that builds the feature, and that task turns the row on.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.11 and appendix A
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected


## Instructions
1. Take the programs from the study's file 7 and appendix A (samples: `~/.local/state/tslean-drafts/coverage-study/` and `~/.local/state/tslean-drafts/false/`); commit them as fixtures with provenance.
2. Run each function alone and in one module with the others: the outcome must be the same.
3. The verdict is computed from Node's output and the evaluated Lean term. A program whose task is still open is listed with that task id as an expected failure; the list must be empty for the soundness gate, and an entry that passes makes the test fail until it is removed.
4. Batch the Lean runs, so that the step stays within a minute or two.

## Acceptance criteria
- [ ] a program that is changed to give a wrong value makes the step fail
- [ ] the expected-failure list names only open tasks
- [ ] `npx vitest run packages/translate/test/unsound-programs.test.ts` → exit 0, red before the change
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
