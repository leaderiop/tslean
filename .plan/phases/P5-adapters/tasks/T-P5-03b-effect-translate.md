---
id: T-P5-03b
title: "Translator Effect adapter and corpus regeneration"
phase: P5
lane: adapters
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P5-02, T-P5-03a, T-P5-01b, T-P2-09, T-P3-08]
human_gate: null
touches:
  - "packages/translate/src/adapters/effect.ts"
  - "packages/translate/src/emit.ts"
  - "lean/TsLeanCorpus/**"
  - "fixtures/golden/tsir/**"
  - "packages/front/src/lower/module.ts"
  - "lean/TsLean/Lib/Effect.lean"
kpis: []
adrs: [ADR-EL-016]
evidence: []
---

# T-P5-03b — Translator Effect adapter and corpus regeneration

> **Status:** `todo` · **Size:** M · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-02](T-P5-02-effect-adapter-front.md), [T-P5-03a](T-P5-03a-effect-lean-model.md), [T-P5-01b](T-P5-01b-effect-spec-clarifications.md), [T-P2-09](../../P2-translator/tasks/T-P2-09-corpus-lean.md), [T-P3-08](../../P3-ownership/tasks/T-P3-08-ownership-integration.md)
> **Unblocks:** [T-P5-04a](T-P5-04a-effect-proof-port-a.md), [T-P5-04b](T-P5-04b-effect-proof-port-b.md), [T-P5-04c](T-P5-04c-effect-proof-port-c.md), [T-P5-04d](T-P5-04d-effect-proof-port-d.md), [T-P5-04e](T-P5-04e-effect-proof-port-e.md)

## Goal

The translator emits Effect TSIR (`genBlock`, `lib` Effect types, ports) into `EffM`, replacing the P2 opaque placeholders. The corpus is regenerated and builds.

## Why

It completes the Effect path end to end.

## Read first

- `packages/translate/src/*`

## Deliverables

- the adapter + regenerated corpus

## Instructions

1. Target EL-COMP-011 rev 1.2 §10 (the TSIR encoding T-P5-02 produces). Remove the TSL-E400 gate (`effectComputationUse` in `packages/front/src/lower/module.ts`) in the same change that adds the emission, regenerate goldens/corpus, and list every status change.
2. (T-P5-02 review) Enforce what the front-end does not check yet: a `sync` thunk body must lower to a pure, total term (a thunk that may throw or calls a fallible function refuses, §4 `sync`), and a JavaScript exception raised in an `Effect.gen` body or a row's callback (including through a call of a plain function that throws) is routed to `EffFault.die` or refused, never to `EffFault.fail` (§2). Each with a negative test.
3. (T-P5-01b review) Update the docstrings of `lean/TsLean/Lib/Effect.lean` to the pinned rev-1.1 spellings (`Effect.flatMap(ea, f)`, `Effect.catch(fst, () => snd)` for `orElse`, `Effect.result(ea)` for `either`, `Effect.catchTag(ea, "Tag", handler)`); docstrings only, no change to a definition.

## Acceptance criteria

- [ ] `lake build TsLeanCorpus` exits 0
- [ ] `node scripts/gen-corpus-lean.mjs --check` exits 0
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
