---
id: T-P5-03a
title: "`TsLean.Lib.Effect` Lean model and spec lemmas"
phase: P5
lane: adapters
status: claimed
owner: omp-adapters-03a
claimed_at: 2026-09-29T00:18Z
size: L
priority: normal
depends_on: [T-P5-01, T-P1-09]
human_gate: null
touches:
  - "lean/TsLean/Lib/Effect.lean"
  - "lean/TsLean/Tests/Effect.lean"
  - "lean/TsLean/Tests.lean"
  - "lean/TsLean.lean"
kpis: []
adrs: [ADR-EL-016]
evidence: []
---

# T-P5-03a — `TsLean.Lib.Effect` Lean model and spec lemmas

> **Status:** `todo` · **Size:** L · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-01](T-P5-01-effect-adapter-spec.md), [T-P1-09](../../P1-lean-core/tasks/T-P1-09-spec-facade.md)
> **Unblocks:** [T-P5-03b](T-P5-03b-effect-translate.md)

## Goal

`EffM R E A` (a reader over `JsResult`, with typed failures vs defects), its monad instance, the combinators from the Effect adapter spec, `@[spec]` lemmas and `partial_fixpoint` monotonicity lemmas.

## Why

The Effect-based pilot theorems need a faithful and provable model (ADR-EL-016).

## Read first

- `spec/components/011-effect-adapter.md`
- `lean/TsLean/Spec.lean`

## Deliverables

- the module + tests

## Instructions

1. Keep `EffM` a reader over `JsResult`, so the facade applies unchanged.

## Acceptance criteria

- [ ] `lake build TsLean` and `lake build TsLean.Tests` exit 0
- [ ] the axiom check passes
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Keep `EffFault.fail e` and `EffFault.die` distinct.

## Out of scope

- Translator (T-P5-03b)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
