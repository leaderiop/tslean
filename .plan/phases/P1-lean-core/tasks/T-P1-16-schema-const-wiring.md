---
id: T-P1-16
title: "Schema module constants lower as wiring, and schema unions resolve identifier members"
phase: P1
lane: lean
status: review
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

- [x] `pnpm vitest run packages/front/test/union-capability.test.ts` passes
- [x] census re-run: E213 and E103 strictly below their T-P1-15 values (53/73), before/after in the handoff
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Cycles: `const A = Schema.Union([B])`, `const B = Schema.Struct({ a: A })` — the resolution must terminate (cycle set on const names).
- Only module-level `Schema.*` consts are wiring — a local variable or a non-Schema call keeps today's behavior.

## Out of scope

- Modeling Schema transforms/validations (P5)
- Lowering schema consts to VALUE IR (they stay type-only wiring)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T10:40Z · omp-proc-m0-06 · in-progress → review
- Did: both halves landed. **Value level (wiring):** `lowerModuleConst` recognizes module consts whose initializer is a `Schema.*` call and records them as `typeOnly` — schema wiring, excluded from refusal accounting (the legacy census's wiring bucket) — instead of refusing TSL-E213 on the opaque library callee. **Type level (identifier members):** `Schema.Union` members that are sibling const IDENTIFIERS resolve recursively to those consts' initializers (generalized `schemaConstTextOf`; cycle-guarded by a resolving set, depth 16; `Schema.Struct` members become variants, nested-union members refuse with a sharp TSL-E103 detail). Corpus TSIR goldens regenerated: the manifest drops the Schema-const refusal entries (identity-schema/matcher-union fixtures wire now) and regeneration is byte-identical. EL-COMP-018 revision 1.1 (identifier members + wiring outcome) + spec/README Change History 1.140.
- Acceptance: `pnpm vitest run packages/front/test/union-capability.test.ts` → 5 passed (wiring outcome; identifier-member resolution; the T-P1-15 shapes still green). Census re-run (deterministic artifact): **E213 53 → 30, E103 73 → 69, E214 35 → 14** — all three strictly below the T-P1-15 values ✓; extracted 41/558 with typeOnly/wiring 220 (the wiring bucket is the schema layer the type mapper now owns; the extraction RATE counts value-level extractions only — the schema layer is intentionally type-only). `pnpm check` → exit 0 (check-plan 153 valid, ccr 135/135, golden freshness + byte-identical regeneration, front hygiene, determinism, assumption lint).
- Evidence: branch `tsl/T-P1-16-schema-const-wiring`; packages/front/src/lower/module.ts (wiring branch), packages/front/src/types.ts (identifier resolution), packages/front/test/union-capability.test.ts + fixtures, fixtures/golden/tsir/manifest.json (regenerated), spec/components/009-discriminated-unions.md rev 1.1, spec/README.md 1.140.
- Deviations: the census artifact `.reports/tsl/census/qadi.json` regenerated locally but NOT committed (outside touches; deterministic regeneration with QADI_SRC set). The golden manifest regeneration is committed — the manifest's refusal entries for schema consts are the documented-refusal contract, and this capability retires exactly those entries.
- Open: the residual E103 (69) decomposes into Match.type pipelines / Context.Tag shapes / unknown-typed member fields — each its own slice; object-literal-vs-union-ref (E214 14) likewise.
- Next: Reviewer — rebase onto main before merge (P3 lanes are fast); the golden regeneration must land WITH the capability (the freshness gate enforces it).
