---
id: T-P1-16
title: "Schema module constants lower as wiring, and schema unions resolve identifier members"
phase: P1
lane: lean
status: claimed
owner: omp-proc-m0-06
claimed_at: 2026-09-28T10:00:00Z
size: M
priority: normal
depends_on: [T-P1-15]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/union-capability.test.ts"
  - "packages/front/test/fixtures/union-capability/"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: [ADR-EL-003]
evidence: []
ccr: CCR-EL-136
---

# T-P1-16 — Schema module constants lower as wiring, and schema unions resolve identifier members

> **Status:** `claimed` · **Size:** M · **Lane:** lean · **Priority:** high
> **Depends on:** [T-P1-15](T-P1-15-discriminated-union-capability.md)
> **Unblocks:** TSL-C1 re-measurement (the biggest lever on the 7.3 % rate)

## Goal

Two halves of the schema-const slice (the census's E213×53 / E103×73 lever):
1. **Value level:** `const X = Schema.Union([...])` / `Schema.Struct(...)` module constants lower as SCHEMA WIRING — outcome `typeOnly`, excluded from refusal accounting (the legacy census's wiring bucket) — instead of TSL-E213 "identifier Schema does not resolve".
2. **Type level:** `Schema.Union` members that are IDENTIFIERS referencing sibling schema consts (`Schema.Union([SubjectRef, ActionRef])`) resolve recursively to those consts' `Schema.Struct` initializers (cycle + depth guarded), so qadi's `ValueRef`-style unions map.

## Why

The qadi schema modules declare every model as a `Schema.*` const; the value-level refusal poisons the module and the identifier members hide the union shapes from the mapper. T-P1-15's census: E213×53 (top-2), E103×73.

## Read first

- `.reports/tsl/census/qadi.json` (E213/E103 rows)
- [08 D-10](../../../../.research/08-review.md)

## Deliverables

- wiring outcome for `Schema.*` module constants (init callee in the `Schema.` namespace)
- identifier-member resolution in the schema union mapper (cycle set + depth 16)
- tests in `packages/front/test/union-capability.test.ts` (identifier members positive; wiring outcome positive; non-schema call consts still refuse E213)

## Instructions

1. Identifier members resolve through the same source-text initializer lookup as T-P1-15's `schemaUnionCallOf`, generalized to any sibling const; a cycle (const referencing itself transitively) refuses honestly.
2. Wiring detection: module-level const whose initializer is a `Schema.*` call (or array/object of them) → `typeOnly`; anything else keeps today's behavior (no scope creep).

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/union-capability.test.ts` passes
- [ ] census re-run: E213 and E103 strictly below their T-P1-15 values (53/73), before/after in the handoff
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Cycles: `const A = Schema.Union([B])`, `const B = Schema.Struct({ a: A })` — the resolution must terminate (cycle set on const names).
- Only module-level `Schema.*` consts are wiring — a local variable or a non-Schema call keeps today's behavior.

## Out of scope

- Modeling Schema transforms/validations (P5)
- Lowering schema consts to VALUE IR (they stay type-only wiring)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
