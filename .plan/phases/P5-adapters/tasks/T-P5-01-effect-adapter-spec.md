---
id: T-P5-01
title: "Effect adapter semantics spec"
phase: P5
lane: adapters
status: claimed
owner: omp-lean-p1-06
claimed_at: 2026-09-28T12:40Z
ccr: CCR-EL-140
size: M
priority: normal
depends_on: [T-P2-06, T-M0-10c]
human_gate: null
touches:
  - "spec/components/011-effect-adapter.md"
  - "spec/components/index.yaml"
  - "spec/README.md"
  - "spec/components/001-effect-adapter-matrix.md"
kpis: []
adrs: [ADR-EL-016]
evidence: []
---

# T-P5-01 — Effect adapter semantics spec

> **Status:** `todo` · **Size:** M · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P2-06](../../P2-translator/tasks/T-P2-06-emit-functions.md), [T-M0-10c](../../M0-stabilize/tasks/T-M0-10c-adrs-batch-c.md)
> **Unblocks:** [T-P5-02](T-P5-02-effect-adapter-front.md), [T-P5-05](T-P5-05-async-adapter.md), [T-P5-03a](T-P5-03a-effect-lean-model.md)

## Goal

`spec/components/011-effect-adapter.md` defines the Lean meaning of the supported Effect surface: `Effect<A, E, R>` ↦ `EffM R E A := R → JsResult (EffFault E) A` (typed failures `E` vs defects), `Effect.gen` blocks with `yield*` binds, `succeed`/`fail`/`sync`/`map`/`flatMap`/`catchTag`/`orElse`/`either`/`option`, `Context.Service` ports as fields of the `R` record (generalizing the legacy svc-0), `Layer.succeed` as DI wiring (not verified; an ASSUMED binding), `Data.TaggedError`/`Data.TaggedClass` as union variants, `Schema` values as type-level definitions plus decode boundaries (ASSUMED unless validated), and sequential semantics only (no fibers, no concurrency) as an explicit assumption.

## Why

The legacy pipeline hard-codes Effect in the core (`src/effect-adapter.ts`, svc-0, gen-as-identity). Generality requires Effect to be one adapter among others (ADR-EL-016), with its semantics written down.

## Read first

- `src/effect-adapter.ts`, `spec/components/001-effect-adapter-matrix.md`
- `src/elir.ts` header (svc-0 dialect)
- Effect 4 RC docs/types in `node_modules/effect/dist/*.d.ts`

## Deliverables

- spec 011 + the matrix doc updated + a CCR row

## Instructions

1. List every Effect API used by the 15 fixtures (`grep -ho "Effect\.[a-zA-Z]*\|Schema\.[a-zA-Z]*\|Data\.[a-zA-Z]*\|Context\.[a-zA-Z]*\|Layer\.[a-zA-Z]*" fixtures/apps/*.ts | sort | uniq -c`) and make sure each has a row: modelled, opaque, or refused.

## Acceptance criteria

- [ ] spec gates exit 0
- [ ] the API usage list is fully covered (in the doc's table)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Effect 4 is an RC. Key the model on declaration origin + export name, and record the version range.

## Out of scope

- Fibers, Scope/resources, Streams (refused; a later adapter version)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
