---
id: T-P1-08
title: "Map, Set, Math and Object built-ins"
phase: P1
lane: lean
status: claimed
owner: omp-lean-p1-07
claimed_at: 2026-09-27T03:44:25Z
size: M
priority: normal
depends_on: [T-P1-06]
human_gate: null
touches:
  - "lean/TsLean/Map.lean"
  - "lean/TsLean/Set.lean"
  - "lean/TsLean/Math.lean"
  - "lean/TsLean/Object.lean"
  - "lean/TsLean/Tests/GridCollections.lean"
  - "lean/TsLean/Tests.lean"
  - "scripts/grids/collections.mjs"
  - "spec/components/015-jscollections-semantics.md"
  - "spec/components/index.yaml"
  - "spec/README.md"
  - "lean/TsLean.lean"
kpis: [TSL-S7]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-106
---

# T-P1-08 — Map, Set, Math and Object built-ins

> **Status:** `todo` · **Size:** M · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-P1-06](T-P1-06-jsstring.md)
> **Unblocks:** [T-P1-EXIT](T-P1-EXIT-p1-exit.md), [T-P2-03](../../P2-translator/tasks/T-P2-03-emit-types.md), [T-P4-01](../../P4-drt/tasks/T-P4-01-value-encoding.md), [T-P5-06](../../P5-adapters/tasks/T-P5-06-json-adapter.md), [T-P1-12](T-P1-12-p1-normative.md)

## Goal

Insertion-ordered `JsMap`/`JsSet` over primitive keys (SameValueZero), the Math functions on JsNum, and `Object.keys/entries/hasOwn` over **exact** records (generated per record type by the translator, with the library providing the generic pieces), each with grid tests.

## Why

Needed for the qadi corpus (`groupByFirst`, permission sets) and generally. Primitive-only keys implement ADR-EL-012's identity rule.

## Read first

- [JsString/Array reference › Map/Set](../../../reference/JSSTRING-ARRAY-semantics.md)

## Deliverables

- the four modules + grids + `spec/components/015-jscollections-semantics.md` + a CCR row

## Instructions

1. `new Map(entries)` with duplicate keys: the value overwrites, the **first position is kept**. `delete` then `set` moves the key to the end. Put both in the grid.

## Acceptance criteria

- [ ] `lake build TsLean` exits 0 with grids
- [ ] `node scripts/check-lean-axioms.mjs TsLean` exits 0
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- The key type class: define `JsKey` for `JsNum`/`JsString`/`Bool`, with SameValueZero equality (NaN = NaN).

## Out of scope

- WeakMap/WeakSet, object keys (refused)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
