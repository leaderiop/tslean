---
id: T-P2-53
title: "`Array#toSorted` (comparator and comparator-less) lowers to the facade like `sort`; an imported alias element type reaches the comparator-less rows"
phase: P2
lane: translate
status: in-progress
owner: wf43-impl-T-P2-53
claimed_at: 2026-12-11T10:46:13Z
size: S
priority: normal
depends_on: [T-P2-29]
human_gate: null
touches:
  - "packages/tsir/src/builtins/es/array.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/test/builtins-forms.test.ts"
  - "packages/tsir/test/builtins-flow-facts.test.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/translate/src/facade.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/array-to-sorted.test.ts"
  - "packages/translate/test/fixtures/array-to-sorted/**"
  - "spec/components/014-jsarray-semantics.md"
  - "spec/README.md"
kpis: [TSL-E3]
adrs: []
evidence: []
ccr: CCR-EL-292
---

# T-P2-53 — `Array#toSorted` through the facade

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Found by:** T-P2-29 review (claude-reviewer-p229, 2026-09-30).

## Goal

`xs.toSorted()` and `xs.toSorted(cmp)` (ECMA-262 §23.1.3.34) lower to the same facade rows as `sort` (`sortDefaultStr`, `sortDefault`, `TsLean.Array.toSorted`). `toSorted` does not mutate its receiver, so no freshness condition applies (no TSL-E313). It also differs from `sort` in one row: holes are read as `undefined`, which is vacuous over the element types that are admitted.

## Why (measured on the T-P2-29 branch)

- `export const f = (xs: readonly number[]): number[] => xs.toSorted((a, b) => a - b)` in a fixture with `target: es2022` is refused TSL-E212, and there is no registry row `lib:es/Array#prototype.toSorted`. The Lean library already has an exact `TsLean.Array.toSorted` (T-P2-29 §7), so only the registry row and the translator row are missing.
- T-P2-29 admits a comparator-less sort only when the IR element type is literally `str`/`num`. A module-local `type S = string; S[]` is resolved (probe: `sortDefaultStr`), but the handoff reports that an alias the translator does not resolve (an imported alias) stays the opaque external. Measure that case, and resolve it or record why it cannot be resolved.

## Deliverables

- Registry row `lib:es/Array#prototype.toSorted` (and `ReadonlyArray`), with the same call-shape and element-type rules as `sort`: exactly 2 comparator parameters, no possibly-`undefined` elements, and comparator-less only over string/number. Translator rows by shape.
- A test like `packages/translate/test/array-sort.test.ts`: Node-computed `#guard` rows with the same failure justification (throws / frac / inconsistent), a `toSorted` on a parameter extracting (no TSL-E313), and the unmodelled shapes staying external. The test must be red on main.
- A probe for an imported alias element type: resolve it, or refuse it with a located reason.
- EL-COMP-014 §6.3 row, with a CCR.
