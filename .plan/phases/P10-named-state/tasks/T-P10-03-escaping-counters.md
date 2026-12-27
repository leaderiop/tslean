---
id: T-P10-03
title: "A closure that keeps and changes its own variable: counters, `once`, `memoize`"
phase: P10
lane: translate
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P10-02, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/ownership/captures.ts"
  - "packages/front/src/lower/expr/lambda.ts"
  - "packages/translate/src/funs.ts"
  - "packages/front/test/escaping-counters.test.ts"
  - "packages/front/test/fixtures/escaping-counters/**"
  - "packages/translate/test/escaping-counters.test.ts"
  - "packages/translate/test/fixtures/escaping-counters/**"
  - "fixtures/README.md"
kpis: []
adrs: [ADR-EL-020]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P10-03 — A closure that keeps and changes its own variable: counters, `once`, `memoize`

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Each call of the outer function makes a new named cell that its closures share.

## Why
Two closures over one variable must see each other's writes.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.2 step B
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/ownership/captures.ts`
- `packages/front/src/lower/expr.ts`
- `packages/translate/src/funs.ts`

## Instructions
1. A cell per creation, with an identity of its own: two counters do not share.
2. A cell that is stored in an unknown place needs the heap: refuse and name P12's rule.

## Acceptance criteria
- [ ] two counters made by one function equal Node over interleaved calls
- [ ] `npx vitest run packages/front/test/escaping-counters.test.ts packages/translate/test/escaping-counters.test.ts` → exit 0, red before the change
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
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/lambda.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
