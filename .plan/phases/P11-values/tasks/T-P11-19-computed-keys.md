---
id: T-P11-19
title: "`o[k]` with a union key, computed keys, `delete` and `for…in`"
phase: P11
lane: translate
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P11-18, T-P6-360, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/lower/expr/index-read.ts"
  - "packages/front/src/lower/expr/union-key.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/translate/src/expr/index-read.ts"
  - "packages/front/test/computed-keys.test.ts"
  - "packages/front/test/fixtures/computed-keys/**"
  - "packages/translate/test/computed-keys.test.ts"
  - "packages/translate/test/fixtures/computed-keys/**"
  - "fixtures/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P11-19 — `o[k]` with a union key, computed keys, `delete` and `for…in`

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Keys that are values work on records and dictionaries.

## Why
The type cannot fix the field, so a match on the key is needed.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.4 Records
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/lower/expr.ts`
- `packages/front/src/lower/stmt.ts`
- `packages/translate/src/expr.ts`

## Instructions
1. A union key becomes a match with the type of each field.
2. `{ [k]: v }` with a literal, a union or a text key.
3. `delete` on a dictionary; on an optional field it leaves no key, which is not `undefined`.
4. `for…in` only where the standard fixes the order.

## Acceptance criteria
- [ ] the forms equal Node, also with the key `"__proto__"`: refused or equal
- [ ] `npx vitest run packages/front/test/computed-keys.test.ts packages/translate/test/computed-keys.test.ts` → exit 0, red before the change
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
- `depends_on` += T-P6-360, T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/index-read.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/index-read.ts`, `expr/union-key.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
