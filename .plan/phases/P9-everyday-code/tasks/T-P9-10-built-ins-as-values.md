---
id: T-P9-10
title: "`filter(Boolean)`, `map(String)`, `map(Number)`: a global function used as a value"
phase: P9
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P9-08, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/lower/expr/lib-call.ts"
  - "packages/front/src/lower/expr/var.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/translate/src/facade.ts"
  - "packages/front/test/built-ins-as-values.test.ts"
  - "packages/front/test/fixtures/built-ins-as-values/**"
  - "packages/translate/test/built-ins-as-values.test.ts"
  - "packages/translate/test/fixtures/built-ins-as-values/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P9-10 — `filter(Boolean)`, `map(String)`, `map(Number)`: a global function used as a value

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A modelled built-in can be passed as a callback.

## Why
27 declarations of std-semver wait for it.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.4 Calls
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/lower/expr.ts`
- `packages/tsir/src/builtins/forms.ts`
- `packages/translate/src/facade.ts`

## Instructions
1. The value takes the arguments the caller gives: `map(parseInt)` gets the index as radix, and `["1","2","3"].map(parseInt)` is `[1, NaN, NaN]`.
2. `filter(Boolean)` narrows as TypeScript 5.5 and later do.

## Acceptance criteria
- [ ] the `parseInt` row and the falsy values of `Boolean` equal Node
- [ ] `npx vitest run packages/front/test/built-ins-as-values.test.ts packages/translate/test/built-ins-as-values.test.ts` → exit 0, red before the change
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
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/lib-call.ts`, `expr/var.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
