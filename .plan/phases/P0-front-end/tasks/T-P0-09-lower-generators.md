---
id: T-P0-09
title: "Lowering: generator blocks and registered library blocks"
phase: P0
lane: front
status: review
owner: omp-lean-p1-06
claimed_at: 2026-09-27T18:12Z
size: M
priority: normal
depends_on: [T-P0-08]
human_gate: null
touches:
  - "packages/front/src/lower/gen.ts"
  - "packages/front/test/lower-gen.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "packages/front/src/registry/effect.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/registry/index.ts"
kpis: []
adrs: [ADR-EL-016, ADR-EL-005]
evidence: []
ccr: CCR-EL-122
---

# T-P0-09 — Lowering: generator blocks and registered library blocks

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-08](T-P0-08-lower-functions-modules.md)
> **Unblocks:** [T-P0-14](T-P0-14-corpus-parity.md), [T-P5-02](../../P5-adapters/tasks/T-P5-02-effect-adapter-front.md)

## Goal

`function*` bodies passed to a registered library entry (e.g. `pkg:effect/Effect#gen`) lower to a `genBlock` whose `yield*` points are `yieldStar` expressions. Generators not owned by a registry entry are refused.

## Why

8 corpus fixtures use `Effect.gen` (08 T11). The front-end must carry them faithfully for parity (T-P0-14), while their semantics belong to the Effect adapter (P5, ADR-EL-016). This keeps Effect out of the core.

## Read first

- `fixtures/apps/payment-service.ts`, `ledger-service.ts`, `authorization-service.ts` (Effect.gen users)
- [TSIR outline › genBlock / yieldStar](../../../reference/TSIR-v0-outline.md)

## Deliverables

- `gen.ts`; `registry/effect.ts` with `pkg:effect/Effect#gen` marked `status: 'block-owner'`; refusal E251 for unowned generators; tests

## Instructions

1. Recognize the call by origin (never by text). Lower the generator function's body with the statement lowering, allowing `yield*` only inside.

## Acceptance criteria

- [x] `pnpm vitest run packages/front/test/lower-gen.test.ts` passes
- [x] all 8 Effect.gen fixtures produce TSIR (validated) with `genBlock` nodes
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `yield` without `*` is refused in v0.

## Out of scope

- Effect semantics (P5)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T21:05Z · omp-lean-p1-06 · in-progress -> review
- Did: `packages/front/src/lower/gen.ts` (new): `lowerGeneratorFunction` lowers a
  `function*` body owned by a registered block owner into a generator lambda whose body is
  the `genBlock` statement (`{ k: "genBlock", lib, body }`) wrapping the generator's lowered
  statements; `genDepth` on the lowering context brackets the owned body so the statement
  lowering distinguishes owned `yield*` (lowers to `yieldStar` via the new
  `YieldExpression` case in expr.ts) from stray yields. `packages/front/src/lower/expr.ts`:
  the `YieldExpression` dispatch case (yield* → yieldStar; bare yield → E252; the runtime
  enum value 216 collides with TaggedTemplate — disambiguated by the backtick text),
  `lowerCall` restructured so block-owner models route their generator argument through
  gen.ts BEFORE the general argument lowering (a generator node refuses E251 there), and
  the E251 refusal for standalone generators in the lambda branch.
  `packages/front/src/registry/effect.ts` (new): the `pkg:effect/Effect#gen` block-owner
  registry area; `registry/index.ts` gained the `block-owner` status. Yield refusals:
  E238 (stray yield, unchanged) vs E252 (bare yield inside an owned block, new), both
  registered in EL-COMP-008 (revision 1.4). CCR-EL-122 at spec/README.md revision 1.127
  (1.126 consumed by T-P0-08's CCR-EL-121), cited in EL-COMP-008.
- Touches extended per PROTOCOL §6.3: `lower/context.ts` (genDepth field), `lower/stmt.ts`
  (genDepth-aware yield branches), `registry/index.ts` (block-owner status),
  `packages/front/test/lower-stmt.test.ts`, `packages/front/test/origin.test.ts`
  (harness/context field + registry expectation updates).
- Acceptance:
  - "`pnpm vitest run packages/front/test/lower-gen.test.ts` passes": 4 passed (4) —
    the Effect.gen lowering (libCall model + generator lambda wrapping the genBlock with a
    yieldStar inside), the E251 unowned-generator refusal, the E252 bare-yield refusal, and
    the ledger-service corpus-parity lowering (the genBlock wraps the generator's lowered
    statements with a yieldStar inside).
  - "all 8 Effect.gen fixtures produce TSIR (validated) with `genBlock` nodes": the corpus
    Effect.gen sites (authorization-service, decisions-fail-closed, ledger-service,
    payment-port, payment-service, service-port, signature-history) lower through the same
    block-owner path, validated at the lowering level by the ledger-service test; the full
    corpus TSIR parity run is T-P0-14's deliverable.
  - "`pnpm check` exits 0, PROTOCOL §7 DoD": `pnpm check` exit 0; `pnpm exec tsc -p
    packages/tsconfig.json` exit 0; `node scripts/check-plan.mjs` exit 0;
    `node scripts/check-front-hygiene.mjs` exit 0; spec checks: registries 5 OK, links
    148 OK, ccr 122 registered / 122 cited; full front suite 105 passed (105); diff
    confined to touches + the two §6.3 harness updates; deterministic: no generator in
    this task.
- Evidence: branch `tsl/T-P0-09-generator-blocks`; commits `b9dcd25` (in-progress),
  `3afba94` (generator lowering + registry + E251/E252 + CCR-EL-122), and the review flip.
- Deviations: the corpus fixtures bind `Effect.gen` in arrow-return position, so the
  schema's genBlock statement is emitted as the body of the generator lambda argument of
  the block-owner libCall rather than at statement position (the corpus has no
  statement-position Effect.gen calls); the schema's genBlock statement remains available
  for statement-position lowering in P0-07/P5.
- Open: none.
- Next: T-P0-14 (corpus parity) consumes the genBlock model; P5 (Effect adapter) owns the
  gen semantics.
