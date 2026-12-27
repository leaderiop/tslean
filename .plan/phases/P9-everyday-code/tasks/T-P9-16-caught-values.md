---
id: T-P9-16
title: "`catch (e)` with `e` used: `e instanceof Error`, `e.message`, error classes with fields, `this.name = …`"
phase: P9
lane: front
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P9-15, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/expr/type-test.ts"
  - "packages/front/src/lower/expr/field.ts"
  - "packages/front/src/types/classes.ts"
  - "lean/TsLean/Value.lean"
  - "packages/front/test/caught-values.test.ts"
  - "packages/front/test/fixtures/caught-values/**"
  - "packages/translate/test/caught-values.test.ts"
  - "packages/translate/test/fixtures/caught-values/**"
  - "fixtures/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P9-16 — `catch (e)` with `e` used: `e instanceof Error`, `e.message`, error classes with fields, `this.name = …`

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The caught value has the inferred union and is narrowed by `instanceof`.

## Why
142 declarations wait for tested unknown values, and `catch` is their most common source.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.7
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/lower/stmt.ts`
- `packages/front/src/lower/expr.ts`
- `packages/front/src/types/classes.ts`
- `lean/TsLean/Value.lean`

## Instructions
1. `Error`, its standard subclasses and the project's `extends Error` classes, with fields, `cause` and `name`.
2. `message` of an engine error and `stack` are contracts, never text we invent.
3. `instanceof` here covers error classes only; the general tag is P12's. Unsound programs 20 and 21 (a structural fake, and the false branch of `instanceof`) become live rows for error classes. The constructors built here are those of `extends Error` classes only: `super(message)`, plain field assignments and `this.name`; the general ones are P12's.

## Acceptance criteria
- [ ] `catch (e) { if (e instanceof MyError) return e.code; throw e }` equals Node
- [ ] an object literal typed as an error class is not taken for an instance
- [ ] `npx vitest run packages/front/test/caught-values.test.ts packages/translate/test/caught-values.test.ts` → exit 0, red before the change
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
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/type-test.ts`, `expr/field.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
