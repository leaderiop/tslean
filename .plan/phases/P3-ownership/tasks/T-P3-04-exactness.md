---
id: T-P3-04
title: "Exactness analysis for reflective operations"
phase: P3
lane: front
status: review
owner: omp-lean-p1-06
claimed_at: 2026-09-28T09:20Z
size: M
priority: normal
depends_on: [T-P3-01]
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
kpis: [TSL-S4]
adrs: [ADR-EL-012]
evidence: []
---

# T-P3-04 — Exactness analysis for reflective operations

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P3-01](T-P3-01-ownership-spec.md)
> **Unblocks:** [T-P5-06](../../P5-adapters/tasks/T-P5-06-json-adapter.md), [T-P3-08](T-P3-08-ownership-integration.md)

## Goal

`Object.keys/values/entries`, object spread, `JSON.stringify`, `in` and `for…in` are accepted only on values whose runtime key set provably equals the static type (created by an object literal in verified code, or received through a declared exact boundary). Otherwise they're refused or become an `exactness` assumption.

## Why

Structural typing lets a subtype with extra fields flow into a supertype-typed variable. Reflective operations then observe fields the Lean structure doesn't have (review T4).

## Read first

- `spec/components/007-ownership-tier1.md`

## Deliverables

- `exact.ts` (a flow-insensitive 'exact origin' analysis over TSIR) + tests

## Instructions

1. Parameters are **not** exact by default. Reflective use on a parameter → refuse, unless the function carries `//@ exact <param>` (recorded as an ASSUMED boundary).

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/ownership-exact.test.ts` passes
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Spread in object *construction* (`{...a, x: 1}`) is also reflective over `a`'s runtime keys.

## Out of scope

- Schema-validated exactness (P5-07)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T10:30Z · omp-lean-p1-06 · in-progress -> review
- Did: `packages/front/src/ownership/exact.ts` (new) — the flow-insensitive exact-origin
  analysis over TSIR (spec 007 §6 R-Exact). Origins: object/array literals and
  spread-constructions over exact bases are exact (a spread is itself reflective over the
  base's runtime keys — the task pitfall — so the base must be exact); a direct alias
  (`const alias = exact`) carries the origin; call results, field/index reads, and
  external results are unknown origins (v0; P5-07 owns the schema-validated lane).
  Parameters are NOT exact by default. Reflective set: `Object.keys/values/entries`
  (registered libCalls, receiver preserved) and `JSON.stringify`/unregistered Object
  methods (ext calls — the ext id is what the analysis sees; the v0 ext ids separate
  owner and method with `#` OR a dotted prototype path, so the matcher takes the segment
  after whichever comes last). Verdicts: reflective use on an exact local → accepted;
  on a parameter carried through a DECLARED exact boundary (`//@ exact <param>`, passed
  as an analysis option until the annotation scanner lands at T-P3-08) → recorded as an
  ASSUMED exactness in `assumptions` for the report; otherwise → TSL-E305. A local is
  exact only when EVERY reaching definition binds an exact value (flow-insensitive).
  `packages/front/test/ownership-exact.test.ts` (new) + the ownership-exact fixture —
  8 tests: literal and alias accepted; spread-over-exact accepted and its result exact;
  reflection on a parameter, the spread-over-parameter pitfall, `JSON.stringify` on a
  parameter, and a call result all refused (E305); a declared boundary accepted with the
  assumption recorded; deterministic double run.
- Acceptance: `pnpm vitest run packages/front/test/ownership-exact.test.ts` → 8 passed
  (8); `pnpm vitest run packages/front/test/` → 181 passed (181); `pnpm check` exit 0
  (plan lint, front hygiene, tsc clean, goldens byte-identical, 0 undeclared
  assumptions); diff confined to exact.ts + the test + its fixture dir + the task file.
- Evidence: branch `tsl/T-P3-04-exactness` @ the review flip; commit "exact origin
  analysis ..." + the in-progress and review flips.
- Deviations: (1) the `//@ exact <param>` annotation scanner is T-P3-08's (specs.ts /
  extract.ts outside these touches) — the boundary SEMANTICS live here as an analysis
  option, tests pass the names directly. (2) `for…in` and `in` never reach this
  analysis: the statement/expression layers refuse them upstream (TSL-E230-block /
  TSL-E201), so the operative reflective set in v0 TSIR is keys/values/entries, object
  spread, and JSON.stringify. (3) No CCR: E305 is already registered (EL-COMP-008 rev
  1.6, CCR-EL-132) and this task emits it without changing any registered meaning;
  spec/components/008-tsl-diagnostics.md is unchanged. (4) The TsirProgram `Assumption`
  schema has no `exactness` kind, so the ASSUMED boundaries are carried in the analysis
  result (`assumptions`) for the report instead of module `assumptions`; widening the
  schema is T-P3-08's integration call.
- Open: none.
- Next: T-P3-08 wires `analyzeExactness` into extraction (plus the annotation scanner
  and the CODES/schema additions); T-P5-06 consumes the exactness result for the JSON
  adapter.
