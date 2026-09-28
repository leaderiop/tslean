---
id: T-P2-06
title: "Functions, recursion and pure-vs-monadic emission"
phase: P2
lane: translate
status: claimed
owner: omp-lean-p1-04
claimed_at: 2026-09-28T16:31:49Z
size: M
priority: critical-path
depends_on: [T-P2-05, T-P0-18]
human_gate: null
touches:
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/emit.ts"
  - "packages/translate/src/index.ts"
  - "packages/translate/test/funs.test.ts"
kpis: []
adrs: [ADR-EL-007, ADR-EL-010]
evidence: []
---

# T-P2-06 — Functions, recursion and pure-vs-monadic emission

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** critical-path
> **Depends on:** [T-P2-05](T-P2-05-emit-statements-loops.md), [T-P0-18](../../P0-front-end/tasks/T-P0-18-thrown-types.md)
> **Unblocks:** [T-P2-08](T-P2-08-source-maps.md), [T-P2-09](T-P2-09-corpus-lean.md), [T-P3-05](../../P3-ownership/tasks/T-P3-05-backward-functions.md), [T-P5-01](../../P5-adapters/tasks/T-P5-01-effect-adapter-spec.md), [T-P5-05](../../P5-adapters/tasks/T-P5-05-async-adapter.md), [T-P2-16](T-P2-16-mutation-gate.md)

## Goal

Each TsirFunction becomes a Lean `def` in `JsResult ε`, where ε is the thrown-type union (or `Empty` when it never throws). Self- and mutual recursion use `partial_fixpoint` (a `mutual` block, ordered by id). There's **no** `termination_by`/`decreasing_by` synthesis. `translateProgram(tsir) → files` assembles Types/Funs/templates per module.

## Why

ADR-EL-007: termination is a separate proof, not a generation-time obligation. That removes a whole class of legacy emitter complexity (termination hint synthesis, e.g. `mapAttach`, CCR-EL-088).

## Read first

- `src/emitLean.ts` termination synthesis (to understand what's removed)
- [ADR-EL-007](../../../decisions/README.md)

## Deliverables

- `funs.ts`, `emit.ts` (the entry `translateProgram`)
- tests: a mutually recursive pair; a function with a thrown error type; a never-throwing function uses `JsResult Empty`

## Instructions

1. The thrown type: from TSIR `throws`. Declare an inductive per function or reuse the union decl when the thrown values are one union type.

## Acceptance criteria

- [ ] `pnpm vitest run packages/translate/test/funs.test.ts` passes
- [ ] `grep -rn "termination_by\|decreasing_by" packages/translate/src` is empty
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `partial_fixpoint` requires the result type to be inhabited or the monad to be a CCPO. `ExceptT … Option` is fine (EV-07).

## Out of scope

- Externals (T-P2-07)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
