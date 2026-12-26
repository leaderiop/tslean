---
id: T-P13-03
title: "`unknown`, `catch (e: any)` and `JSON.parse` without `as` use the universal value; the 14 special-case tasks close with it"
phase: P13
lane: translate
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P13-02]
human_gate: null
touches:
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/unknown-holders.ts"
  - "packages/translate/src/unknown-match.ts"
  - "packages/translate/src/adapters/json.ts"
  - "packages/front/test/unknown-by-the-same-rule.test.ts"
  - "packages/front/test/fixtures/unknown-by-the-same-rule/**"
  - "packages/translate/test/unknown-by-the-same-rule.test.ts"
  - "packages/translate/test/fixtures/unknown-by-the-same-rule/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-018]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P13-03 — `unknown`, `catch (e: any)` and `JSON.parse` without `as` use the universal value; the 14 special-case tasks close with it

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
One rule reads every unknown value, and the special rules are deleted.

## Why
T-P6-213, 218, 219, 221, 238, 239, 250, 260, 264, 268, 278, 284, 285 and 286 are special cases of this rule (D-31).

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.5 and 5.3
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/lower/unknown-uses.ts`
- `packages/front/src/unknown-holders.ts`
- `packages/translate/src/unknown-match.ts`
- `packages/translate/src/adapters/json.ts`

## Instructions
1. Run the red samples of the 14 tasks first: they are the acceptance rows.
2. Replace the special rules by the general one and delete them; a rule that must stay is explained.
3. For each of the 14 tasks write one line in its handoff: which row shows it. They then become eligible and are closed by a short review.

## Acceptance criteria
- [ ] all samples of the 14 tasks equal Node
- [ ] the diff removes more lines of special rules than it adds
- [ ] `npx vitest run packages/front/test/unknown-by-the-same-rule.test.ts packages/translate/test/unknown-by-the-same-rule.test.ts` → exit 0, red before the change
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
