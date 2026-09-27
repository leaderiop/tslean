---
id: T-PS-02
title: "`//@ requires` / `//@ ensures` annotations → TSIR specs"
phase: PS
lane: front
status: claimed
owner: omp-lean-p1-06
claimed_at: 2026-09-27T21:55Z
size: M
priority: normal
depends_on: [T-P0-06, T-P0-08]
human_gate: null
touches:
  - "packages/front/src/specs.ts"
  - "packages/front/test/specs.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/lower/module.ts"
kpis: []
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-125
---

# T-PS-02 — `//@ requires` / `//@ ensures` annotations → TSIR specs

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-06](../../P0-front-end/tasks/T-P0-06-lower-expressions.md), [T-P0-08](../../P0-front-end/tasks/T-P0-08-lower-functions-modules.md)
> **Unblocks:** [T-PS-03](T-PS-03-smt-planner.md), [T-P3-08](../../P3-ownership/tasks/T-P3-08-ownership-integration.md)

## Goal

JSDoc-style line annotations `//@ requires <TS boolean expr>` and `//@ ensures <TS boolean expr over params and \result>` directly above a function are parsed with the TS parser, lowered with the expression lowering (so they're typed and resolved), and stored in `TsirFunction.specs`.

## Why

SMT needs machine-readable properties, and users need a lightweight way to state them in TS. Keeping the syntax compatible with LemmaScript's `//@` style avoids fragmenting the ecosystem (`.research/06 §4`).

## Read first

- LemmaScript README (annotation syntax), https://github.com/midspiral/LemmaScript
- `packages/front/src/lower/expr.ts`

## Deliverables

- `specs.ts` + tests; a TSIR schema minor-version note in spec 005 + a CCR row

## Instructions

1. Parse the annotation text as a TS expression via a synthetic source file (in `tsapi.ts`), then map identifiers to the function's parameters. `\result` becomes a reserved binding.

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/specs.test.ts` passes
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Specs must be side-effect free: refuse calls to non-pure functions inside them.

## Out of scope

- Generating Lean theorem statements from specs (a later task, if wanted)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
