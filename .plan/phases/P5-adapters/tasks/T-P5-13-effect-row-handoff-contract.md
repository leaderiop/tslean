---
id: T-P5-13
title: "R-External: an Effect row as a contracted callee (Effect.fail(e) of a record another name reaches)"
phase: P5
lane: adapters
status: in-progress
owner: wf102-impl-T-P5-13
claimed_at: 2026-12-17T07:13Z
size: M
priority: normal
depends_on: [T-P5-03b]
human_gate: null
touches:
  - "packages/front/src/ownership/external.ts"
  - "packages/front/src/registry/effect.ts"
  - "packages/front/test/effect-row-handoff*.test.ts"
  - "packages/front/test/mutation-registry.test.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/fixtures/effect-row-handoff*/**"
  - "fixtures/README.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: []
adrs: [ADR-EL-016]
evidence: []
ccr: CCR-EL-327
---

# T-P5-13 — R-External: an Effect row as a contracted callee

> **Status:** `todo` · **Size:** M · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-03b](T-P5-03b-effect-translate.md)

## Goal

Decide, and implement, how R-External (EL-COMP-007, `TSL-E309`, `packages/front/src/ownership/external.ts`) judges a value handed to an Effect row (`pkg:effect/Effect#fail`, `#succeed`, and the other `pkg:effect/…` library calls), so the basic shape `Effect.fail(e)` of a record parameter is either admitted soundly or refused with a reason that names the row's contract.

## Why

T-P5-03b removed the TSL-E400 gate, and the ownership passes now judge Effect computations. Every `pkg:` library call is an UNCONTRACTED external there (a `libCall` carries no `TsirExternal.contract`), so a record that another name reaches, handed to `Effect.fail` / `Effect.succeed`, is refused `TSL-E309`: `packages/front/test/fixtures/effect-adapter/rows.ts#failRow` (`Effect.fail(e)`, `e: AppError` a parameter) and `#genRow` (`yield* Effect.fail(onNegative)`), a local bound to an object literal, and a call's result (T-P5-03b reviewer finding F6). An object literal is accepted (uniquely owned). An Effect row does not write its argument, but it CAPTURES it: the effect description retains the value until it runs, so a write between building and running the effect would change the failure JavaScript carries while the model's copy does not change. The rule must say which places of each row are `captures` (and that none is `modifies`), and when a captured record another name reaches is still safe (for example: the value is never written by anyone, R-UniqueParam / readonly-by-use facts).

## Read first

- `packages/front/src/ownership/external.ts` (the contracted case: `contractedHandOff`; `holdsWritable`)
- `packages/front/src/registry/effect.ts` (the Effect rows' registry entries)
- EL-COMP-007 R-External; EL-COMP-011 §2, §4 and §10 (*v0 limits of the emission*)
- the T-P5-03b handoff (reviewer finding F6)

## Deliverables

- a contract (places `captures`, no `modifies`) for each Effect row the front end lowers to a `libCall`, read by R-External, or a documented decision that the refusal stays, with the reason in its message;
- if admitted: a sound condition under which a captured record another name reaches is accepted, with a negative test where a write between building and running the effect is refused;
- `rows.ts#failRow` / `#genRow` status recorded (extracted, or refused with the contract's reason); the regenerated TSIR goldens, Lean corpus and digest if any corpus declaration's status changes.

## Instructions

1. Read F6 in the T-P5-03b handoff. Decide the rule against EL-COMP-007; if it changes the rule, it needs a CCR.
2. Keep every case that a write after the hand-off could make observable refused.

## Acceptance criteria

- [ ] `npx vitest run packages/front` exits 0, with the new tests
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- An Effect value itself holds no writable slot (`holdsWritable`, T-P5-03b); its ARGUMENTS can.

## Out of scope

- The translator's v0 emission limits (EL-COMP-011 §10).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-16T22:00Z · wf97-impl-T-P5-03b · filed (todo)
- Filed from the T-P5-03b review round (finding F6): with the TSL-E400 gate gone, `Effect.fail(e)` of a record another name reaches is refused `TSL-E309` (R-External treats every `pkg:effect/…` row as an uncontracted external).
