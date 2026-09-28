---
id: T-P0-23
title: "Front-end: keep the receiver of member-call extCalls"
phase: P0
lane: front
status: claimed
owner: omp-front-p0-24
claimed_at: 2026-09-28T20:09Z
size: S
priority: critical-path
depends_on: [T-P0-14]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/**"
  - "packages/tsir/src/schema.ts"
  - "fixtures/golden/tsir/**"
  - "spec/components/**"
kpis: [TSL-S5]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-141
---

# T-P0-23 — Front-end: keep the receiver of member-call extCalls

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** critical-path
> **Depends on:** [T-P0-14](T-P0-14-corpus-parity.md)
> **Unblocks:** any faithful translation of a receiver-mutating or receiver-reading library call (`xs.find(f)`, `arr.push(x)`, `m.set(k, v)`) — the corpus externals (T-P2-09-F2) can only be receiver-less until this lands.

## Goal

`lowerCall` keeps the receiver of a member call routed to an `extCall`, exactly as it already does for `libCall`. Today `rules.find((r) => r.applies)` lowers to `extCall x:es/ReadonlyArray#prototype.find` with `args: [lambda]` and **no receiver**, so the collection searched is lost.

## Why

Found by T-P2-09-F2 while deriving the corpus externals from the call sites (fixtures `label-lattice`, `combining-algorithms`, `ledger-service`, `group-by-head`, …: 38 receiver-less extCalls in 47 modules). `packages/front/src/ownership/local.ts` already documents it as a "known v0 frontier: member-call receivers are dropped by the v0 lowering". It is a genuine defect, not a design choice: the translated function calls `find(f)` and can never mean `xs.find(f)`, so any proof about such a function is about a different program, and the ownership analysis has to refuse (TSL-E306) receiver mutation inside `for…of` bodies it cannot see.

## Read first

- `packages/front/src/lower/expr.ts` (the `libCall` branch keeps `receiver`; the `extCall` branch at the end of the member-call case does not)
- `packages/tsir/src/schema.ts` (`extCall` has no `receiver` field; `libCall` has `receiver: TsirExpr | null`)
- `packages/translate/src/externals.ts` (`externalSignature`: receiver-less today)
- `packages/front/src/ownership/local.ts`, `exact.ts`, `params.ts` (consumers of receiver-less extCalls)

## Deliverables

- TSIR: `extCall` gains `receiver: TsirExpr | null` (schema bump or additive optional field per ADR-EL-005's versioning rule; CCR if `spec/` changes).
- Lowering fills it; goldens regenerated (`node scripts/gen-tsir-goldens.mjs`).
- The ownership passes use the receiver instead of the conservative refusal where the receiver is a tracked local.
- Translator: `externalSignature` takes the receiver type as the first parameter (`p0`); corpus regenerated.

## Acceptance criteria

- [ ] a unit test lowers `xs.find(f)` and asserts the extCall carries `receiver` = `xs`
- [ ] `node scripts/gen-tsir-goldens.mjs --check`, `node scripts/gen-corpus-lean.mjs --check` exit 0
- [ ] `pnpm check` exits 0

## Out of scope

- Modelling `find`/`map`/`filter`… as facade functions (they are `libCall` candidates, T-P5 adapters).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
