---
id: T-P0-18
title: "Thrown-type unions, catch policy and built-in throws"
phase: P0
lane: front
status: claimed
owner: omp-proc-m0-06
claimed_at: 2026-09-27T23:34:53Z
size: M
priority: normal
depends_on: [T-P0-07, T-P0-10]
human_gate: null
touches:
  - "packages/front/src/throws.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/throws.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
kpis: []
adrs: [ADR-EL-004]
evidence: []
ccr: CCR-EL-126
---

# T-P0-18 — Thrown-type unions, catch policy and built-in throws

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-07](T-P0-07-lower-statements.md), [T-P0-10](T-P0-10-effects-trust.md)
> **Unblocks:** [T-P0-EXIT](T-P0-EXIT-p0-exit.md), [T-P2-06](../../P2-translator/tasks/T-P2-06-emit-functions.md), [T-P0-19](T-P0-19-monomorphization.md)

## Goal

Every TsirFunction's `throws` is a **type** (the union of thrown value types, computed from `throw` statements, callees' `throws`, and built-in throws such as `reduce` on empty → TypeError, `repeat` negative → RangeError), and `catch (e)` is accepted only when the handler just rethrows or the thrown union is known and handled by tag. Otherwise it's refused (`TSL-E2xx`).

## Why

T-P2-06 needs the thrown type to instantiate `JsResult ε` (review I9). 08 D-7 decided the catch policy, but no task implemented it.

## Read first

- [08 D-7](../../../../.research/08-review.md)
- [JsString/Array reference](../../../reference/JSSTRING-ARRAY-semantics.md) (built-in throws)

## Deliverables

- `throws.ts` (fixpoint over the call graph, reusing T-P0-10's machinery) + tests

## Instructions

1. Built-in throws come from the registry entries (add a `throws` field to registry entries).

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/throws.test.ts` passes
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- An external (opaque) callee throws `unknown`. A `catch` around it can only rethrow.

## Out of scope

- The Lean side (T-P2-06)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
