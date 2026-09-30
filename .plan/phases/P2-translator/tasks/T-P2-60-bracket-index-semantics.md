---
id: T-P2-60
title: "Lower `a[i]` / `s[i]` with bracket-index semantics, not `.at()` (a negative or NaN index reads an element where JavaScript gives undefined)"
phase: P2
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/**"
  - "lean/TsLean/Array.lean"
  - "lean/TsLean/String.lean"
  - "scripts/grids/array.mjs"
  - "scripts/grids/string.mjs"
  - "lean/TsLeanCorpus/**"
  - "fixtures/golden/**"
kpis: [TSL-S2, TSL-S3]
adrs: [ADR-EL-008]
evidence: []
---

# T-P2-60 — Bracket-index semantics for `a[i]` and `s[i]`

## Goal

`a[i]` on an array and `s[i]` on a string translate to a library call with ECMAScript property-access semantics (an integer index in `[0, length)` reads the element, every other index — negative, NaN, infinite, too large — is `undefined`), not to `TsLean.Array.atIndex` / `TsLean.JsString.atIdx`, which model `a.at(i)` (a negative index counts from the end; `at(NaN)` reads index 0).

## Why

Found by T-P4-07 (the DRT mutation check), 2026-09-30. `emitIndex` (`packages/translate/src/expr.ts`, "`a[i]`: `atIndex` yields an option") emits `TsLean.Array.atIndex arr idx` for every bracket index, and `atIndex` is documented and implemented as JS `a.at(i)` (`lean/TsLean/Array.lean`: "a negative `int` counts from the end. `nan` truncates to `+0`"). So `[1, 2, 3][-1]` is `undefined` in JavaScript but `some 3` in the model, and `xs[NaN]` is `undefined` in JavaScript but `xs[0]?` in the model — a translation defect that proofs about the Lean would inherit. `s[i]` has the same shape through `JsString.atIdx` (while `JsString.get` exists with bracket semantics). No corpus index can be negative or NaN today (`segments[segments.length - 1]` with a non-empty split, `flattened[0]`, `b[i]` with `i` from an index callback), so the DRT gate does not see it; the mutation check did (a `-1` index mutant in `SimplifyPolicy.simplify` read the only element instead of failing).

## Read first

- `packages/translate/src/expr.ts` `emitIndex`
- `lean/TsLean/Array.lean` `getIndex`, `atIndex`; `lean/TsLean/String.lean` `get`, `atIdx`
- EL-COMP-014 (the array/string facade rows)

## Deliverables

- `emitIndex` emits a bracket-index facade call (e.g. `TsLean.Array.getIndex`/`JsString.get` or monadic twins), `atIndex`/`atIdx` stay for `.at()` calls
- Node grid rows for `a[i]`/`s[i]` at negative, NaN, ±Infinity, fractional and out-of-range indices
- corpus Lean and goldens regenerated with their generators; FieldPathShape/SimplifyPolicy proofs re-checked

## Instructions

1. Add the bracket-index facade functions with grid rows against Node, then switch `emitIndex`.
2. Regenerate the corpus (`scripts/gen-corpus-lean.mjs`) and re-run `pnpm ts-lean drt --profile pr` and `node scripts/drt-mutation.mjs`: the `simplify:const-1:1`/`const-1:3` equivalence entries in `scripts/drt-mutation.mjs` rely on `.at()` semantics and must be revisited (they become killed or outside-only).

## Acceptance criteria

- [ ] a translator test: `(xs: number[]) => xs[-1]` and `xs[NaN]` translate to calls answering `undefined` (none)
- [ ] grid rows for the new facade functions agree with Node
- [ ] `node scripts/drt-mutation.mjs` exits 0 (equivalence register updated)
- [ ] `pnpm check` exits 0

## Pitfalls

- A `frac` index is never integral, so `a[frac]` is `undefined` exactly (no `nonIntegral` failure is needed, unlike `.at()`, which truncates it).

## Out of scope

- `.at()` calls themselves (already correct).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
