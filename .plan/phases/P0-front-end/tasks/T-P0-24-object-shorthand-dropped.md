---
id: T-P0-24
title: "Front-end: object-literal shorthand properties and silently unlowered exports"
phase: P0
lane: front
status: claimed
owner: omp-front-p0-24
claimed_at: 2026-09-28T19:09Z
size: S
priority: critical-path
depends_on: [T-P0-14]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/**"
  - "fixtures/golden/tsir/**"
kpis: [TSL-S5, TSL-S1]
adrs: [ADR-EL-005]
evidence: []
---

# T-P0-24 — Front-end: object-literal shorthand properties and silently unlowered exports

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** critical-path
> **Depends on:** [T-P0-14](T-P0-14-corpus-parity.md)
> **Unblocks:** corpus modules `label-lattice`, `ledger-service`, `payment-service`, `policy-field-options`, `policy-history-options`, `policy-relationship-signature` (the residual failures of `lake build TsLeanCorpus` after T-P2-09-F1/F2/F3).

## Goal

1. `lowerObjectLiteral` lowers **shorthand property assignments** (`{ level, compartments }`, SyntaxKind 304). Today `property.kind !== 303` skips them without a diagnostic, so `return { level, compartments: … }` becomes an `object` with only `compartments`: the record is missing a required field and the translated program is not the source program.
2. An exported expression-bodied arrow whose body is a conditional over object literals is either lowered or **refused with a TSL diagnostic**. `apps/void-and-return-record.ts#fieldsKey` (`(fields) => (fields === undefined ? {} : { fields })`) is absent from its golden (`functions: []`, `diagnostics: undefined`) while three other modules call it (`v:apps/void-and-return-record.ts#fieldsKey`), i.e. a silent drop that turns into an unknown identifier in Lean.

## Why

Found by T-P2-09-F3/F2 while sweeping the corpus build: `Fields missing: level` (label-lattice), `Fields missing: account` (ledger-service), `Fields missing: paymentId, receipt` (payment-service) and `Unknown identifier …VoidAndReturnRecord.fieldsKey` (three modules). Silent omission is the worst failure mode of the front-end (KPI TSL-S1: refuse, never guess).

## Read first

- `packages/front/src/lower/expr.ts` `lowerObjectLiteral` (the `303` check) and `propertyNameText`
- `packages/front/src/lower/module.ts` (how exported `const f = (…) => expr` are collected)
- `fixtures/apps/{label-lattice,ledger-service,payment-service,void-and-return-record}.ts`

## Deliverables

- shorthand properties lowered as `{ name, value: var }`; a test per shape (`{ a }`, `{ a, b: 1 }`, `{ ...s, a }`);
- the `fieldsKey` shape lowered or refused with a registered code; a test that no exported declaration disappears without a diagnostic;
- goldens and corpus regenerated.

## Acceptance criteria

- [ ] `lake build TsLeanCorpus.Apps.LabelLattice` no longer reports `Fields missing` (other classes may remain: see the frontier report)
- [ ] every exported function of `fixtures/apps/*.ts` appears in its golden or has a diagnostic — a new check in `packages/front/test`
- [ ] `node scripts/gen-tsir-goldens.mjs --check`, `node scripts/gen-corpus-lean.mjs --check` exit 0
- [ ] `pnpm check` exits 0

## Out of scope

- Cross-module structural record identity (`label-lattice` → `security-label`): a translator slice (see the frontier report).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
