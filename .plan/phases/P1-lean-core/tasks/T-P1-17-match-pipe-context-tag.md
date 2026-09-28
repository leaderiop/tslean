---
id: T-P1-17
title: "Match.pipe and Context.Tag shapes: sharp classification for the residual E103 class"
phase: P1
lane: lean
status: claimed
owner: omp-proc-m0-06
claimed_at: 2026-09-28T11:10:00Z
size: M
priority: normal
depends_on: [T-P1-16]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/types.ts"
  - "packages/front/test/hardening.test.ts"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: [ADR-EL-003]
evidence: []
ccr: CCR-EL-137
---

# T-P1-17 — Match.pipe and Context.Tag shapes: sharp classification for the residual E103 class

> **Status:** `claimed` · **Size:** M · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-P1-16](T-P1-16-schema-const-wiring.md)
> **Unblocks:** TSL-C1 re-measurement

## Goal

The census's residual 69 TSL-E103 declarations sit on two Effect-specific shapes:
1. `Match.type<T>().pipe(Match.when(…), Match.exhaustive)` bodies (qadi Evaluate.ts/Explanation.ts: the exhaustive pattern-match evaluators),
2. `Context.Tag`-shaped service references (MatcherContext and friends).

This task classifies every residual E103 to one of those shapes (or a third, named class), and for each: either map what the v0 dialect has (the matched union T maps via the T-P1-15 capability; the pipe CHAIN itself is outside the value dialect and refuses with a registered, SHARP code), or record the class as a standing limitation with the census numbers before/after. No silent generic E103 remain for these shapes: a Match.pipe body refuses with a dedicated code naming the construct.

## Why

The top refusal class is down to its Effect-specific core; the P0-parity and TSL-C1 evidence chains need the residual attributed per-shape, not bundled into one generic union code.

## Read first

- `.reports/tsl/census/qadi.json` (the residual E103 rows)
- [08 D-10](../../../../.research/08-review.md)

## Deliverables

- classification table in the handoff (per residual E103: shape, disposition)
- a dedicated registered code for the Match.pipe / Context.Tag value constructs (negative tests in `packages/front/test/hardening.test.ts`)
- census re-run: E103 before/after (the shape refusals move OFF the generic code)

## Instructions

1. Probe per declaration (fresh child per probe — native faults desync the channel).
2. Register the new code in 008 (EL-COMP-008) with the qadi counterexample as the message hint; never refuse generically.

## Acceptance criteria

- [ ] every residual E103 is attributed to a named shape in the handoff table
- [ ] the new code is registered in 008 with a negative test
- [ ] census re-run with determinism proof; before/after in the handoff
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Match.when callbacks ARE lambdas the lowering may already handle — probe before refusing.
- Do not lower Effect semantics (P5's lane): the pipe chain stays refused, only the CLASSIFICATION sharpens.

## Out of scope

- Lowering Match.pipe/Context.Tag semantics (P5)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
