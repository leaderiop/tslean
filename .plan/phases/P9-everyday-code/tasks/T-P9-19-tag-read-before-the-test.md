---
id: T-P9-19
title: "A field all variants share, read before the tag is tested, is refused at translate"
phase: P9
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-332, T-P6-360]
human_gate: null
touches:
  - "packages/translate/src/expr/field.ts"
  - "packages/translate/src/expr/tag-reads.ts"
  - "packages/translate/src/unions.ts"
  - "packages/translate/test/tag-read-before-the-test.test.ts"
  - "packages/translate/test/fixtures/tag-read-before-the-test/**"
  - "fixtures/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P9-19 — A field all variants share, read before the tag is tested, is refused at translate

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
`s.name` works on a union whose variants all have `name`.

## Why
Report section 6.3.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 6.3
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/translate/src/expr.ts`
- `packages/translate/src/unions.ts`

## Instructions
1. Match on the variant and read the field; a field with different types has the union type.
2. Writes to a shared field too (T-P6-296).
3. The same after a test that leaves several variants: `case "bar": case "box": return s.len`, a `default` that stands for two variants, an `else`. The read is refused `TSL-E500` there too, although each variant left has the field (found by T-P6-324).

## Acceptance criteria
- [ ] the forms equal Node
- [ ] `npx vitest run packages/translate/test/tag-read-before-the-test.test.ts` → exit 0, red before the change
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
- `depends_on` += T-P6-360: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/field.ts`, `expr/tag-reads.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.
