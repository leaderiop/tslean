---
id: T-P4-03
title: "Arbitrary deriver: TSIR types → fast-check"
phase: P4
lane: drt
status: claimed
owner: omp-lean-p1-04
claimed_at: 2026-09-27T05:46:35Z
size: L
priority: normal
depends_on: [T-P4-01]
human_gate: null
touches:
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/test/arbitrary.test.ts"
  - "packages/drt/package.json"
  - "pnpm-lock.yaml"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
---

# T-P4-03 — Arbitrary deriver: TSIR types → fast-check

> **Status:** `todo` · **Size:** L · **Lane:** drt · **Priority:** normal
> **Depends on:** [T-P4-01](T-P4-01-value-encoding.md)
> **Unblocks:** [T-P4-05](T-P4-05-drt-gate.md), [T-PS-05](../../PS-smt/tasks/T-PS-05-smt-inputs.md), [T-P5-07](../../P5-adapters/tasks/T-P5-07-schema-inputs.md)

## Goal

`arbitraryFor(type)` builds fast-check arbitraries for every TsirType: numbers weighted toward special and boundary values (0, −0, ±1, ±2^53−1, ±2^53, 0.5, NaN, ±∞), strings including astral characters and lone surrogates, records, discriminated unions, options (undefined vs present), arrays/maps/sets with size bounds, recursive types via `fc.letrec` with a depth bound, and a **heap-shaped** mode that deliberately shares sub-objects (to exercise the P3 refusals and identity handling).

## Why

Generator quality decides what DRT can find. Cedar's paper documents generators that produced 35.5 % trivial cases and missed bugs until they were improved (review T10a; R-10).

## Read first

- fast-check docs (`fc.letrec`, `fc.oneof` weights, `fc.constantFrom`)
- TsirType schema

## Deliverables

- `arbitrary.ts` + tests (distribution sanity: ≥ 10 % of generated numbers are special values; recursive depth respected)
- `fast-check` pinned **exactly** (latest 4.x) as a dependency of `@ts-lean/drt`

## Instructions

1. Seeds: every run logs its seed and case count, so failures are reproducible.

## Acceptance criteria

- [ ] `pnpm vitest run packages/drt/test/arbitrary.test.ts` passes
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Pin `fast-check` as a **direct** dependency of `@ts-lean/drt`. It isn't in `pnpm-lock.yaml` today (an orphan copy sits in `.pnpm`; review I13).

## Out of scope

- Precondition-aware generation (PS-05)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
