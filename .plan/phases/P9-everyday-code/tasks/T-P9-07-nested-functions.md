---
id: T-P9-07
title: "A function declared inside a function, a local arrow that calls itself, and a `let` set in `try` or `switch`"
phase: P9
lane: front
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P6-332, T-P9-08, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/expr/lambda.ts"
  - "packages/front/src/lower/expr/var.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/funs.ts"
  - "packages/front/test/nested-functions.test.ts"
  - "packages/front/test/fixtures/nested-functions/**"
  - "packages/translate/test/nested-functions.test.ts"
  - "packages/translate/test/fixtures/nested-functions/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P9-07 — A function declared inside a function, a local arrow that calls itself, and a `let` set in `try` or `switch`

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Local functions, also recursive and mutually recursive ones, extract.

## Why
E232 says "hoists unpredictably". At the top of a strict function body hoisting is well defined. 159 declarations wait for this with the other calls.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.4 Calls
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/lower/stmt.ts`
- `packages/front/src/lower/expr.ts`
- `packages/translate/src/stmt.ts`
- `packages/translate/src/funs.ts`

## Instructions
1. A nested declaration is available in its whole block. In a nested block, strict mode rules apply.
2. A local recursive function becomes a `partial_fixpoint` definition that takes what it captures.
3. `let r` that each path of a `try` or a `switch` sets is assigned as in an `if`.

## Acceptance criteria
- [ ] mutual recursion, capture of a parameter and a call before the declaration equal Node
- [ ] unsound program 12 (a narrowing kept over a call of a nested function that writes) and 15 (a nested function called before the `const` it reads is initialised) are live rows: refused, fault, or Node's `ReferenceError`
- [ ] `npx vitest run packages/front/test/nested-functions.test.ts packages/translate/test/nested-functions.test.ts` → exit 0, red before the change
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
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/lambda.ts`, `expr/var.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
