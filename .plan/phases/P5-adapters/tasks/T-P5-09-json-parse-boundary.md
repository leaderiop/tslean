---
id: T-P5-09
title: "JSON.parse boundary: a guarded unknown result and the ASSUMED cast"
phase: P5
lane: adapters
status: in-progress
owner: wf48-impl-T-P5-09
claimed_at: 2026-12-12T05:49:50Z
size: L
priority: normal
depends_on: [T-P5-06, T-P0-45]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/adapters/json.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/adapters/json.ts"
  - "lean/TsLean/Lib/Json.lean"
  - "packages/front/test/adapter-json.test.ts"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: [ADR-EL-016, ADR-EL-001]
evidence: []
ccr: CCR-EL-299
---

# T-P5-09 — JSON.parse boundary: a guarded unknown result and the ASSUMED cast

## Goal

`JSON.parse(s)` becomes a verified trust boundary: its result is `unknown`-typed and is admitted only through verified narrowing guards (`typeof v === "number"`, `Array.isArray`, field tests), or through an explicit cast `JSON.parse(s) as T` recorded as an ASSUMED `cast` assumption. Today both shapes are refused (`TSL-E100`: the lib result is `any`; `TSL-E101`: `unknown` is not modelled in v0).

## Why

The JSON half of T-P5-06's Goal that T-P5-06 could not deliver inside its touches (its handoff, 2026-11-30): there is no `unknown` TSIR type, no Lean carrier for a parsed JSON value, and no external whose result type is chosen per call site. JSON is the most common trust boundary in business code (T-P5-06 Why).

## Read first

- `.plan/phases/P5-adapters/tasks/T-P5-06-json-adapter.md` (the handoff entry)
- `spec/components/011-effect-adapter.md` §12
- `spec/components/007-ownership-tier1.md` §6 (exactness; the `JSON.parse(src)` counterexample)

## Deliverables

- an `unknown` TSIR type (schema version bump) with a Lean carrier for a parsed JSON value (`TsLean.Json.Value`), `JSON.parse` modelled as a fallible parse into it (a `SyntaxError` is a throw), and the guard forms that narrow it
- the cast `JSON.parse(s) as T` as an `assumeCast` with a located `cast` assumption (ASSUMED), its DRT generator producing only `T` values
- tests at `extractProgram`, a corpus example under DRT

## Instructions

1. Decide the representation with the TSIR owners first (schema change: every consumer of `TsirType` sees a new kind).

## Acceptance criteria

- [ ] a guarded `JSON.parse` result and a cast are extracted, translated, built and DRT-green on a corpus example
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `JSON.parse` of a numeric literal beyond the safe range rounds (`JSON.parse("9007199254740993")` is `9007199254740992`): the number rows of EL-COMP-006 must decide it, never the mathematical integer.
- A record type of a cast says nothing about extra keys at runtime (EL-COMP-007 §6 counterexample): the cast value is not exact.

## Out of scope

- A reviver; `JSON.stringify` (T-P5-06, T-P5-10)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T12:00Z · wf17-plan-H14 · todo (plan amendment, PROTOCOL §6.3: re-scoped as a dependent of the one `unknown` construct)
- H-14 (owner, 2026-12-01): `unknown` is one ADR-EL-001 construct with one carrier, `TsLean.Unknown`, owned by T-P0-45 (which also owns the `unknown` TSIR type and the narrowing guards). This task adds **only** the `JSON.parse` external and the ASSUMED cast. A parsed JSON value is `TsLean.Unknown` restricted by an `isJson` predicate (no `other`, no `undef`, finite numbers, unique keys); `lean/TsLean/Lib/Json.lean` defines **no** separate JSON value type. The Deliverables' "an `unknown` TSIR type … `TsLean.Json.Value`" is superseded: reuse T-P0-45's type and carrier.
- Spec 007 R6/R8: this task's `JSON.parse(s) as T` cast, and any `x is DeclaredRecord` predicate it admits, recover a declared record from `unknown`, so this task carries the R6/R8 revision (aliasing of the recovered record) with a CCR reserved at claim. Until that revision lands, such a path is refused; R8's vacuous relation stays sound for every path that does not recover a declared record.
- `depends_on` += T-P0-45; `touches` += `spec/components/007-ownership-tier1.md`, `spec/README.md`; `adrs` += ADR-EL-001.
