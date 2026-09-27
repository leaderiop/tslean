---
id: T-P1-08
title: "Map, Set, Math and Object built-ins"
phase: P1
lane: lean
status: review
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

### 2026-09-27T04:12Z · omp-lean-p1-07 · in-progress → review
- Did: four modules — `lean/TsLean/Map.lean` (`JsKey` SameValueZero key vocabulary over `JsNum`/`JsString`/`Bool`; `JsMap` insertion-ordered assoc list with `ofEntries` dedup keeping the first position, `set` overwrite-in-place vs append, `delete`-then-`set` end reordering, `get`/`has`/`size`/`keys`/`values`/`entriesOf`), `lean/TsLean/Set.lean` (`JsSet` with the same ordering rules via `ofValues`/`add`/`delete`/`has`/`size`/`values`), `lean/TsLean/Math.lean` (`floor`/`ceil`/`trunc`/`round`/`abs`/`sign`/`min`/`max`/`pow` as the EL-COMP-006 rows under JavaScript names), `lean/TsLean/Object.lean` (`keys`/`values`/`entries`/`hasOwn`/`get` over exact records as declaration-order `List (String × α)`). `scripts/grids/collections.mjs` → `GridCollections.lean` (267 Node-derived differential guards; both instruction-1 rules and their Set analogues, SameValueZero NaN and ±0 key rows, cross-type `1` vs `"1"` rows, Math `frac` failure rows beside the exact `abs`-on-`frac` row, empty collections). `spec/components/015-jscollections-semantics.md` (EL-COMP-015) + `index.yaml` EL-COMP-015 + spec/README.md Change History 1.110 (CCR-EL-106). Import-block appends to `lean/TsLean.lean`/`Tests.lean`.
- Acceptance: `~/.elan/bin/lake build TsLean` → exit 0 with grids; `node scripts/check-lean-axioms.mjs TsLean` → exit 0 (17 source files, 640 declarations, clean); `pnpm check` on the branch → exit 0 (PNPM-CHECK-EXIT:0; all six grids up to date via step 49, so existing grids byte-identical; generator double-run sha256-identical); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → all exit 0; `git diff --stat main...HEAD` confined to the touches list + this task file.
- Evidence: branch commits 9896178 (in-progress), 3dd5f7a (modules + grid), db4aafb (spec); worktree ../tsl-T-P1-08.
- Deviations: none to scope. Note: the grid generator encodes `-0` as `int 0` (EL-COMP-006 §2 folding) so no row observes a zero's sign; the SameValueZero ±0 folding is asserted as a size-1 Map row on both sides.
- Open: none.
- Next: reviewer re-runs acceptance from the branch; T-P2-03 (type emission) and T-P4-01 (value encoding) can consume `JsKey`/`JsMap`/`JsSet`; T-P1-12 folds EL-COMP-015 into the P1 normative layer.
