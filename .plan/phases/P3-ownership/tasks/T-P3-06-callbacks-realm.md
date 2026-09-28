---
id: T-P3-06
title: "Callbacks, captures and realm assumptions"
phase: P3
lane: front
status: claimed
owner: omp-lean-p1-04
claimed_at: 2026-09-28T09:57:19Z
size: M
priority: normal
depends_on: [T-P3-02]
human_gate: null
touches:
  - "packages/front/src/ownership/captures.ts"
  - "packages/front/src/ownership/realm.ts"
  - "packages/front/test/ownership-realm.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
kpis: [TSL-S4]
adrs: [ADR-EL-012]
evidence: []
---

# T-P3-06 — Callbacks, captures and realm assumptions

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P3-02](T-P3-02-local-mutation.md)
> **Unblocks:** [T-P5-05](../../P5-adapters/tasks/T-P5-05-async-adapter.md), [T-P3-08](T-P3-08-ownership-integration.md)

## Goal

Lambdas that assign to captured variables are refused (except the documented local accumulator form, if the spec allows it). Types with accessors (`get`/`set`), and uses of `Proxy`, `Reflect`, `Object.defineProperty`, prototype assignment or built-in monkey-patching, are refused. The realm assumptions are attached to every TsirProgram.

## Why

Getters, Proxies and patched built-ins make ordinary property reads and built-in calls effectful. The model assumes they don't happen, so the report must say so (review T5e, ADR-EL-012).

## Read first

- `spec/components/007-ownership-tier1.md` (realm assumptions text)

## Deliverables

- `captures.ts`, `realm.ts` + tests
- the realm assumptions in TSIR `assumptions` (k: `realm`)

## Instructions

1. Accessor detection: check property declarations of every record type used (via the checker: accessor declarations on the symbol).

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/ownership-realm.test.ts` passes
- [ ] every TSIR program carries the realm assumptions (a test)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `class` getters in library `.d.ts` files (e.g. `Map.prototype.size`) are fine: they're modelled built-ins. Only **user** data types matter.

## Out of scope

- Async interleaving (P5-05)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
