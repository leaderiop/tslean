---
id: T-P15-03
title: "More of the Effect API: `pipe`, `tap`, `forEach`, `Layer`, `Option.*`, `Schedule`"
phase: P15
lane: adapters
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P11-21, T-P9-08]
human_gate: null
touches:
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/registry/effect.ts"
  - "lean/TsLean/Lib/Effect.lean"
  - "packages/front/test/effect-api.test.ts"
  - "packages/front/test/fixtures/effect-api/**"
  - "packages/translate/test/effect-api.test.ts"
  - "packages/translate/test/fixtures/effect-api/**"
  - "fixtures/README.md"
  - "docs/supported-effect-api.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P15-03 — More of the Effect API: `pipe`, `tap`, `forEach`, `Layer`, `Option.*`, `Schedule`

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Real Effect code such as qadi extracts.

## Why
120 qadi declarations wait for it; 11 operations are modelled.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.4 Effect
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/adapters/effect.ts`
- `packages/front/src/registry/effect.ts`

## Instructions
1. Rank the operations by their use in qadi, and take them in that order. Never change `../qadi`.
2. `pipe` is an ordinary generic function once generics land.

## Acceptance criteria
- [ ] the count of qadi declarations end to end, before and after
- [ ] `npx vitest run packages/front/test/effect-api.test.ts packages/translate/test/effect-api.test.ts` → exit 0, red before the change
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
