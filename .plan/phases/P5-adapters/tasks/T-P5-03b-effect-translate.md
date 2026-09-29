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

1. —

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
