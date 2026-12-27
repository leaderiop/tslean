---
id: T-P12-03
title: "Emit the heap: shared mutable objects, cycles, elements written in a loop, objects as keys"
phase: P12
lane: translate
status: todo
owner: null
claimed_at: null
size: L
priority: critical-path
depends_on: [T-P12-02, T-P12-01, T-P6-360, T-P6-361]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/src/value.ts"
  - "packages/front/src/lower/expr/object.ts"
  - "packages/front/src/lower/expr/array.ts"
  - "packages/front/src/lower/expr/field.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/translate/src/expr/object.ts"
  - "packages/translate/src/expr/array.ts"
  - "packages/translate/src/expr/eq.ts"
  - "packages/translate/src/expr/field.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/funs.ts"
  - "packages/front/test/shared-objects.test.ts"
  - "packages/front/test/fixtures/shared-objects/**"
  - "packages/translate/test/shared-objects.test.ts"
  - "packages/translate/test/fixtures/shared-objects/**"
  - "fixtures/README.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-020]
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P12-03 — Emit the heap: shared mutable objects, cycles, elements written in a loop, objects as keys

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A type placed in the heap is translated with addresses.

## Why
129 declarations wait for shared objects; without them the ceiling is 266.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.2 step C
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered
- `packages/tsir/src/schema.ts`
- `packages/tsir/src/version.ts`
- `packages/tsir/src/value.ts`
- `packages/front/src/lower/expr.ts`
- `packages/front/src/lower/stmt.ts`

## Instructions
1. Only functions that touch such a type get the state.
2. `includes(o)`, `indexOf(o)`, objects as `Map` and `Set` keys, `WeakMap` and `WeakSet`.
3. An exported function says what it assumes of its arguments: nothing about aliases.
4. Frozen and sealed objects have a flag; a write to one throws. It lifts the refusal of T-P6-294.

## Acceptance criteria
- [ ] the aliasing programs of `fixtures/ownership/negative` and appendix D equal Node
- [ ] S8 gives the `TypeError`
- [ ] `npx vitest run packages/front/test/shared-objects.test.ts packages/translate/test/shared-objects.test.ts` → exit 0, red before the change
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

### 2026-12-26T16:39Z · wf196-impl-T-P8-01 · plan amendment (PROTOCOL §6.3)
- From the memo of T-P8-01 (`.plan/reports/P8-heap-memo.md`, on `main` when that task is done).
- Where the parts of an object may be shared, the heap function stands alone and no pure version is offered for it. zod's `ParseContext`, whose children share `common`, is of this kind (memo experiment 3).

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360, T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/object.ts`, `expr/array.ts`, `expr/eq.ts`, `expr/field.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/object.ts`, `expr/array.ts`, `expr/field.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
