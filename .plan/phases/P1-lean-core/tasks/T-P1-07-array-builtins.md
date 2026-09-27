---
id: T-P1-07
title: "Array built-ins with spec and monotonicity lemmas"
phase: P1
lane: lean
status: claimed
owner: omp-lean-p1-07
claimed_at: 2026-09-27T02:21:00Z
size: L
priority: normal
depends_on: [T-P1-04]
human_gate: null
touches:
  - "lean/TsLean/Array.lean"
  - "lean/TsLean/Tests/GridArray.lean"
  - "lean/TsLean/Tests.lean"
  - "scripts/grids/array.mjs"
  - "spec/components/014-jsarray-semantics.md"
  - "spec/components/index.yaml"
  - "spec/README.md"
  - "lean/TsLean.lean"
kpis: [TSL-S7]
adrs: [ADR-EL-009, ADR-EL-012]
evidence: []
ccr: CCR-EL-104
---

# T-P1-07 — Array built-ins with spec and monotonicity lemmas

> **Status:** `todo` · **Size:** L · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-P1-04](T-P1-04-jsnum-impl-grid.md)
> **Unblocks:** [T-P1-09](T-P1-09-spec-facade.md), [T-P2-04](../../P2-translator/tasks/T-P2-04-emit-expressions.md)

## Goal

`TsLean.Array` models JS arrays as `List α` with index/`at`/`slice`/`concat`/`join`/`includes` (SameValueZero)/`indexOf` (strict)/`map`/`filter`/`find*`/`some`/`every`/`reduce` (with the TypeError case)/`flat(1)`/`flatMap`/`toSorted`/`sort` (stable; default comparator = ToString + UTF-16), pure and monadic callback variants, `@[partial_fixpoint_monotone]` lemmas for every monadic variant, and `@[spec]` lemmas for the VC facade.

## Why

Arrays are the most-used built-in in the corpus. Callback-taking monadic variants used inside `partial_fixpoint` definitions need monotonicity lemmas, or the translator's output won't compile (Lean carrier notes).

## Read first

- [JsString/Array reference › Array](../../../reference/JSSTRING-ARRAY-semantics.md)
- [Lean carrier notes › partial_fixpoint](../../../reference/LEAN-carrier-notes.md)

## Deliverables

- `Array.lean`
- an array grid (Node computes `includes(NaN)` vs `indexOf(NaN)`, `[10,9,1].sort()`, `slice` with negatives, `reduce` on empty → TypeError, `at(-1)`, …)
- `spec/components/014-jsarray-semantics.md` + a CCR row

## Instructions

1. Default sort: convert elements to JsString via the JsNum `String()` row, then stable sort by UTF-16 order. `undefined` elements last.
2. Comparator sort: the comparator returns `JsResult ε JsNum`. `nan` and `0` mean equal, negative means less, positive means greater. A **`frac`** result has no sign in the model → `fail nonIntegral` (review I2). An inconsistent comparator → `fail unsupported`.

## Acceptance criteria

- [ ] `lake build TsLean` exits 0 with grids
- [ ] a test `partial_fixpoint` def that recurses inside `mapM` over a list compiles (proves the monotonicity lemma works)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- The mutating methods (`push`/`sort`/`splice`…) are modelled here as functional updates. The legality of using them on a given array is the front-end's P3 job.

## Out of scope

- Typed arrays, `Array.from` with iterables

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
