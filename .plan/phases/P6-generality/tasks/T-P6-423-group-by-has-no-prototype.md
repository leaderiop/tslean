---
id: T-P6-423
title: '`"toString" in v` of what `Object.groupBy` makes was proven `true`, and Node answers `false`'
phase: P6
lane: front
status: claimed
owner: obj-O9
claimed_at: 2026-12-27T20:36Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/extract.ts"
  - "packages/front/src/no-prototype.ts"
  - "packages/front/test/fixtures/no-prototype/"
  - "packages/front/test/no-prototype.test.ts"
  - "packages/translate/test/fixtures/no-prototype-record/"
  - "packages/translate/test/no-prototype-record.test.ts"
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/src/builtins/es/object.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "spec/README.md"
  - "spec/components/007-ownership-tier1.md"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-459
---

# T-P6-423 — What `Object.groupBy` makes, asked `k in v`

> **Filed 2026-12-27T20:36Z under PROTOCOL §16** by obj-O9: the part of T-P6-421 that the coordinator ordered to land first and alone. T-P6-421 stays open for what comes from outside.

## Goal
A program in which an object without a prototype that it makes itself can get to an `in` of an `unknown` value is refused.

## Why
`const v: unknown = Object.groupBy(xs, (): string => "a"); return typeof v === "object" && v !== null && "toString" in v` was accepted. Lean proved that it never answers `false`; Node answers `false`. No caller is needed for it.

## Read first
- `packages/front/src/no-prototype.ts`: what it follows, and the one thing that stops a way (the type)
- spec 007 §10, *An object without a prototype*

## Instructions
1. By origin, not by name: the catalogue marks the built-in (`facts.nullPrototype`). The declaration that calls it is refused where the object can get to the question.
2. Everyday use stays accepted: read by key, through `Object.entries`, answered, asked with `Object.hasOwn`, copied with `Object.fromEntries`.

## Acceptance criteria
- [ ] `packages/front/test/no-prototype.test.ts` and `packages/translate/test/no-prototype-record.test.ts` → exit 0
- [ ] Hand-applied mutants of each branch are killed
- [ ] `node scripts/record-tsir.mjs --check` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- An object that comes from outside the program: T-P6-421.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
