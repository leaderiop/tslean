---
id: T-P11-14
title: "One function decides each conversion to and from a union, and returns the evidence the emitted code uses"
phase: P11
lane: translate
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P6-332]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/translate/src/unions.ts"
  - "packages/translate/src/typeof-unions.ts"
  - "packages/translate/src/unknown-match.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/union-decisions.test.ts"
  - "packages/translate/test/fixtures/union-decisions/**"
  - "fixtures/README.md"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-14 — One function decides each conversion to and from a union, and returns the evidence the emitted code uses

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The check "this value fits this member" and the emitted code cannot disagree.

## Why
The rules for unions are spread over several modules, and each new form was a new task. Laurel's design.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.6
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/translate/src/unions.ts`
- `packages/translate/src/typeof-unions.ts`
- `packages/translate/src/unknown-match.ts`
- `packages/translate/src/convert.ts`

## Instructions
1. Define the decision with its evidence: the test, the member, the conversion. Every present form goes through it with the same output, byte for byte.
2. A tag keeps its own field, so that a false tag is tested and not dropped (S2, for good).
3. Then the open tasks T-P6-229, 233, 248, 257, 271, 272 and 275 are cases of the decision, not new code: their red samples are rows of this task.

## Acceptance criteria
- [ ] TSIR and Lean goldens do not change in the first step
- [ ] the S2 rows of the unsound suite pass with the check of T-P6-243 removed
- [ ] `npx vitest run packages/translate/test/union-decisions.test.ts` → exit 0, red before the change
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

### 2026-12-26T16:13Z · orchestrator · plan amendment (PROTOCOL §6.3)
- `touches` += `packages/front/src/types/map-type.ts`: T-P6-257, one of the cases of this task, is decided where the front maps a union. A draft is in the detached worktree ../tsl-T-P6-257-draft. Before claiming, compare the red samples of each held task (T-P6-229, 233, 248, 257, 271, 272, 275) with the `touches` and extend them.
