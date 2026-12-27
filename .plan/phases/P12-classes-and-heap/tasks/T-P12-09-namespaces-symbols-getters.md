---
id: T-P12-09
title: "Namespaces with values, symbols, getters in object literals, local classes and class expressions"
phase: P12
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P12-06, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/lower/expr/object.ts"
  - "packages/front/src/lower/expr/field.ts"
  - "packages/front/test/namespaces-symbols-getters.test.ts"
  - "packages/front/test/fixtures/namespaces-symbols-getters/**"
  - "packages/translate/test/namespaces-symbols-getters.test.ts"
  - "packages/translate/test/fixtures/namespaces-symbols-getters/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P12-09 — Namespaces with values, symbols, getters in object literals, local classes and class expressions

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
zod's namespaces are accepted.

## Why
124 declarations wait for it (step X2, which no research plan had). Without it the ceiling is far lower.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.4 and appendix J X2
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/lower/module.ts`
- `packages/front/src/types/map-type.ts`
- `packages/front/src/lower/expr.ts`

## Instructions
1. A namespace is a module of its file; merged ones share it.
2. `unique symbol` constants as keys; `Symbol.iterator` waits for P15.
3. A getter in a literal runs at each read.
4. A class expression whose base is known; computed bases stay refused.
5. A local `enum` in a function.

## Acceptance criteria
- [ ] the namespaces of zod extract
- [ ] `npx vitest run packages/front/test/namespaces-symbols-getters.test.ts packages/translate/test/namespaces-symbols-getters.test.ts` → exit 0, red before the change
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

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/object.ts`, `expr/field.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
