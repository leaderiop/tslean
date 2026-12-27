---
id: T-P9-09
title: "`x.m()`, `this.m()` and `B.f()` after `import * as B` when the exact class or module is known"
phase: P9
lane: translate
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P9-08, T-P6-360, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/lower/expr/call.ts"
  - "packages/front/src/lower/expr/field.ts"
  - "packages/front/src/lower/expr/this.ts"
  - "packages/front/src/types/classes.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/translate/src/expr/call.ts"
  - "packages/front/test/method-calls-on-a-known-class.test.ts"
  - "packages/front/test/fixtures/method-calls-on-a-known-class/**"
  - "packages/translate/test/method-calls-on-a-known-class.test.ts"
  - "packages/translate/test/fixtures/method-calls-on-a-known-class/**"
  - "fixtures/README.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-021]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P9-09 — `x.m()`, `this.m()` and `B.f()` after `import * as B` when the exact class or module is known

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Methods of a class that nothing overrides, and members of a namespace import, are called directly.

## Why
Methods are extracted today but cannot be called. Direct calls cover most code without dispatch.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.3
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/lower/expr.ts`
- `packages/front/src/types/classes.ts`
- `packages/front/src/lower/module.ts`
- `packages/translate/src/expr.ts`

## Instructions
1. The exact class is known after `new C`, or when no class of the project extends `C` and `C` has a private member. Otherwise refuse: an object literal can have a class type without being an instance.
2. The method receives the whole object (D3).
3. Methods written in an object literal that do not read `this`; those that do take their object.
4. `static` read-only fields as constants.
5. "No class of the project extends `C`" is a claim about a closed program: record it for each exported function that takes a `C`, with a counterexample row in the assumption-text test.

## Acceptance criteria
- [ ] C03 to C08 of appendix D and the namespace rows equal Node
- [ ] a structural fake at a class type is refused
- [ ] unsound program 9 through a method parameter faults or equals Node
- [ ] `npx vitest run packages/front/test/method-calls-on-a-known-class.test.ts packages/translate/test/method-calls-on-a-known-class.test.ts` → exit 0, red before the change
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
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/call.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/call.ts`, `expr/field.ts`, `expr/this.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
