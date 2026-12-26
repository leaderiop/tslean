---
id: T-P6-330
title: "Sixteen refusal messages name the wrong cause (TSL-E313, E100, E309, E213, E214, E235, E240, …)"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-321, T-P6-322, T-P6-323, T-P6-252]
human_gate: null
touches:
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/types/classes.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/test/messages-name-the-cause.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-330 — Sixteen refusal messages name the wrong cause (TSL-E313, E100, E309, E213, E214, E235, E240, …)

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A message says what is not supported, at the place that has to change, and never sends the user to something impossible.

## Why
Rows 23 and 35 to 49 of appendix H. E313 blames the `push`, not the later use. E309 asks for a contract that nobody can write. Two messages name tasks that are done. Two print internal numbers ("SyntaxKind 50").

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.5 row 19 and appendix H
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/front/src/diagnostics.ts`
- `packages/front/src/types/classes.ts`
- `packages/front/src/types/collect.ts`
- `packages/front/src/mono.ts`
- `packages/front/src/lower/receiver-mutation.ts`

## Instructions
1. One row per message: program, old text, new text, position.
2. No message names a task id; a guard refuses it.
3. Where the study found that the reason itself no longer holds, name the phase that lifts it in the coverage table, not in the message.

## Acceptance criteria
- [ ] the rows are red before
- [ ] a guard finds no `T-P` and no `SyntaxKind` in user messages
- [ ] `npx vitest run packages/front/test/messages-name-the-cause.test.ts` → exit 0, red before the change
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
