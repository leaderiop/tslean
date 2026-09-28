---
id: T-P3-03
title: "Identity restrictions: primitives only"
phase: P3
lane: front
status: claimed
owner: omp-lean-p1-04
claimed_at: 2026-09-28T09:15:58Z
size: M
priority: normal
depends_on: [T-P3-01]
human_gate: null
touches:
  - "packages/front/src/ownership/identity.ts"
  - "packages/front/test/ownership-identity.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
---

# T-P3-03 — Identity restrictions: primitives only

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P3-01](T-P3-01-ownership-spec.md)
> **Unblocks:** [T-P3-08](T-P3-08-ownership-integration.md)

## Goal

`===`/`!==`, `Map`/`Set` keys, `includes`/`indexOf`/`lastIndexOf` arguments and `switch` scrutinees are accepted only when their static type is primitive (num/str/bool/bigint/undef/null/literal/enum). Otherwise the program is refused with a `TSL-E3xx` code.

## Why

Structural equality in Lean ≠ reference identity in JS (review T3; the legacy `===` → `=` audit is T-M0-08). Primitive-only identity is sound and covers most business code.

## Read first

- `spec/components/007-ownership-tier1.md`

## Deliverables

- `identity.ts` + tests (the object `===` counterexample from the spec is refused)

## Instructions

1. Unions of primitives and literals count as primitive. An `option` of a primitive is primitive (`=== undefined` is fine).

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/ownership-identity.test.ts` passes
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `x === undefined` where x is a record-or-undefined is a nullness test, not identity. Allow it (lower it to `typeTest isUndef`).

## Out of scope

- The heap model for identity (P8)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
