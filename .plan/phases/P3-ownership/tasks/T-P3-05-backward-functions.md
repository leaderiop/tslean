---
id: T-P3-05
title: "Owned-parameter mutation as backward functions"
phase: P3
lane: translate
status: claimed
owner: omp-lean-p1-06
claimed_at: 2026-09-28T11:05Z
size: L
priority: normal
depends_on: [T-P3-02, T-P2-06]
human_gate: null
touches:
  - "packages/front/src/ownership/params.ts"
  - "packages/translate/src/backward.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/translate/test/backward.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
kpis: []
adrs: [ADR-EL-012]
evidence: []
---

# T-P3-05 — Owned-parameter mutation as backward functions

> **Status:** `todo` · **Size:** L · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P3-02](T-P3-02-local-mutation.md), [T-P2-06](../../P2-translator/tasks/T-P2-06-emit-functions.md)
> **Unblocks:** [T-P3-08](T-P3-08-ownership-integration.md)

## Goal

A function that mutates a parameter is accepted only if every call site passes a **uniquely owned** argument (a fresh allocation, or a local whose last use is this call) **and** the callee can't throw after the first mutation. The translator emits the callee returning `(result, updatedParam)`, and the caller rebinds the argument.

## Why

This is Aeneas's `&mut` technique adapted to JS (`.research/07 §2`). The throw-path restriction exists because JS keeps partial mutations on throw, while `ExceptT` would drop the updated state (review T5c).

## Read first

- `spec/components/007-ownership-tier1.md`
- [07 §2 backward functions](../../../../.research/07-aeneas-for-typescript.md)

## Deliverables

- front: call-site uniqueness + the throw-after-mutation check
- translate: the backward emission
- tests on both sides

## Instructions

1. Whole-program: uniqueness needs all call sites. Exported functions with unknown callers are refused (`TSL-E3xx`) unless a `//@ owns <param>` annotation is present, which becomes an ASSUMED contract.

## Acceptance criteria

- [ ] both test files pass
- [ ] a translated example builds in Lean, with a small proof that the caller sees the update
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Callbacks: a lambda that mutates its parameter, passed to `arr.forEach`, is refused in v0 (T-P3-06).

## Out of scope

- Aliased mutation (P8)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
