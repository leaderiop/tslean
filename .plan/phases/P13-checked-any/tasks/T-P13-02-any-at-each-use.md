---
id: T-P13-02
title: "A written `any` is tested at each typed use: reads, calls, operators, assignments"
phase: P13
lane: translate
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P13-01, T-P6-360, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/lower/expr/field.ts"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/front/src/lower/expr/binary.ts"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/translate/src/unknown-match.ts"
  - "packages/translate/src/expr/type-test.ts"
  - "packages/translate/src/expr/field.ts"
  - "packages/translate/src/expr/call.ts"
  - "packages/front/test/any-at-each-use.test.ts"
  - "packages/front/test/fixtures/any-at-each-use/**"
  - "packages/translate/test/any-at-each-use.test.ts"
  - "packages/translate/test/fixtures/any-at-each-use/**"
  - "fixtures/README.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-018]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P13-02 — A written `any` is tested at each typed use: reads, calls, operators, assignments

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
Code with `any` is accepted, and a wrong claim always faults.

## Why
142 declarations wait for it; without `any` the ceiling is 251.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.5
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/front/src/types/map-type.ts`
- `packages/front/src/lower/expr.ts`
- `packages/front/src/lower/unknown-uses.ts`
- `packages/translate/src/unknown-match.ts`
- `packages/translate/src/expr.ts`

## Instructions
1. `a.b.c`, `a[k]`, `a(x)`, `a + 1`, `const n: number = a`, `return a as T`. JavaScript's own behaviour comes first: `a.b` of a nil is a `TypeError`; otherwise own keys come first (`length` and the indices of texts and arrays too), then the names of the built-in prototypes. A name the model lacks there is a model fault, and `undefined` is only for a name known to be absent (ADR-EL-018).
2. A deep type is tested where it is used, not at once: cost, and Node does not test either. The claim is then about the read value.
3. Functions and mutable objects inside `any` go through the heap.

## Acceptance criteria
- [ ] "if the model returns a value, Node returns the same" holds on the DRT for `any` inputs of every kind
- [ ] a wrong `as` never gives an invented answer
- [ ] `Object.keys(a)` of a typed record passed as `any` proves "contains", never "equals"
- [ ] `npx vitest run packages/front/test/any-at-each-use.test.ts packages/translate/test/any-at-each-use.test.ts` → exit 0, red before the change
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
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/type-test.ts`, `expr/field.ts`, `expr/call.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/field.ts`, `expr/call.ts`, `expr/binary.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
