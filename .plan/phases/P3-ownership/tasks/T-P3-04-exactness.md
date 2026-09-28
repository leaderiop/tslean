---
id: T-P3-04
title: "Exactness analysis for reflective operations"
phase: P3
lane: front
status: claimed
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
