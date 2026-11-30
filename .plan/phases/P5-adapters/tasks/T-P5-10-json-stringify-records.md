---
id: T-P5-10
title: "JSON.stringify of exact records: the runtime key order"
phase: P5
lane: adapters
status: in-progress
owner: wf12-impl-T-P5-10
claimed_at: 2026-11-30T06:40:53Z
size: M
priority: normal
depends_on: [T-P5-06]
human_gate: null
touches:
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/translate/src/adapters/json.ts"
  - "packages/translate/src/facade.ts"
  - "lean/TsLean/Lib/Json.lean"
  - "packages/front/test/adapter-json.test.ts"
  - "packages/translate/test/adapter-json.test.ts"
  - "spec/components/011-effect-adapter.md"
  - "spec/README.md"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/src/expr.ts"
  - "packages/front/test/fixtures/adapter-json/**"
  - "packages/translate/test/sourcemap.test.ts"
  - "fixtures/apps/json-keys.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/drt/pr.json"
kpis: [TSL-C1]
adrs: [ADR-EL-016]
evidence: []
ccr: CCR-EL-254
---

# T-P5-10 — JSON.stringify of exact records: the runtime key order

## Goal

`JSON.stringify(r)` of an exact record value (and of arrays, tuples and options of them, aliases and string enums followed) is modelled, with the JSON key order equal to the value's RUNTIME key order, and refused (left the opaque external) wherever that order is not known.

## Why

T-P5-06 modelled only primitives, arrays and tuples (EL-COMP-011 §12). A record's JSON text follows the object's insertion order: `const p: Point = { y: 1, x: 2 }` prints `{"y":1,"x":2}`, while the TSIR record and its Lean structure carry only the declared field order. Exactness (R-Exact) fixes the key SET, not the order. Also the facade rows receive the call's types without the declaration table, so an alias or enum argument stays opaque today.

## Read first

- `.plan/phases/P5-adapters/tasks/T-P5-06-json-adapter.md` (the handoff entry)
- `spec/components/011-effect-adapter.md` §12
- `spec/components/007-ownership-tier1.md` §6

## Deliverables

- a key-order judgement (e.g. every value of the record type is built by literals spelled in declaration order, or a canonical order proof), the record encoder per record declaration, the declaration table passed to the facade row
- tests, and corpus DRT coverage of a record whose literal order differs from its declaration order (it must stay opaque or be ordered correctly)

## Instructions

1. Pass the type resolver to `FacadeCall` (coordinate with whoever owns `packages/translate/src/expr.ts` at the time).

## Acceptance criteria

- [ ] an exact record serializes as Node does on a corpus example, DRT green; a literal spelled out of declaration order is never mis-serialized
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Integer-like keys (`"1"`, `"10"`) are ordered first and numerically by `OrdinaryOwnPropertyKeys`, whatever the insertion order.
- An optional field absent at runtime is omitted, one present with `undefined` is omitted too (`SerializeJSONObject` step 8).

## Out of scope

- `JSON.parse` (T-P5-09)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
