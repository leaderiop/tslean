---
id: T-P2-29
title: "`Array#sort` (comparator-less on `string[]`/`number[]`, and with a comparator) lowers to the facade instead of an opaque external"
phase: P2
lane: translate
status: in-progress
owner: claude-impl-p229
claimed_at: 2026-09-30T10:08Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "lean/TsLean/Array.lean"
  - "lean/TsLean/Tests/GridArray.lean"
  - "scripts/grids/array.mjs"
  - "packages/front/src/registry/*.ts"
  - "packages/translate/src/**"
  - "packages/translate/test/**"
  - "lean/TsLeanCorpus/**"
  - "fixtures/golden/tsir/**"
  - "proof/TsLeanProofs/VisibleFields.lean"
  - "lean/TsLean/String.lean"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/origin.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "spec/components/014-jsarray-semantics.md"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/README.md"
kpis: [TSL-E3]
adrs: []
evidence: [EV-11]
ccr: CCR-EL-171
---

# T-P2-29 — `Array#sort` lowers to the facade

## Goal

`fixtures/apps/visible-fields.ts#unionFields` (`[...new Set([...a, ...b])].sort()`) emits `ext_es_Array_prototype_sort_c2bfd8c6`, an `opaque` external, although `lean/TsLean/Array.lean` already models `sort` with a comparator (`TsLean.Array.sort`, stable merge sort) and `sortDefault` for numbers. No translator row or registry owner routes `Array#sort` to them, and there is no comparator-less STRING sort in the library.

## Why

T-P2-11f (`proof/TsLeanProofs/VisibleFields.lean`) had to state every theorem about the sorted output under the named hypothesis `SortSpec` ("the external returns a permutation of its input sorted by `JsString.le`"), proved satisfiable (`sortSpec_model`) but still a hypothesis about an uninterpreted constant. Interpreting `sort` in the facade removes it: `unionFields_mem`, `unionFields_comm`, `unionFields_witness` and `unionFields_utf16_order` would hold unconditionally.

## Read first

- `lean/TsLean/Array.lean` (`sort`, `toSorted`, `sortDefault`, `mergeSortWith`), `lean/TsLean/String.lean` (`lt`, `le`, `lt_total`).
- `proof/TsLeanProofs/VisibleFields.lean` (`SortSpec`, `sortSpec_model`, `lt_trans'`, `le_trans'`, `le_antisymm'`).
- `packages/front/src/registry/`, the `Array#` rows of the translator (as done for `mapM/filterM` in T-P2-22).

## Deliverables

- `TsLean.Array.sortDefaultStr` (or a generalised `sortDefault` over keys): comparator-less JS `sort()` on `string[]`, compared by `JsString.lt`, with the spec lemmas that make `SortSpec` a theorem (`Perm` and `Pairwise le`), including `JsString.lt_trans`/`le_trans` in `TsLean.String` (the proof file currently reproves them because the library exports only irreflexivity, asymmetry and totality).
- registry owner and translator row for `Array#sort` (both forms; ownership decision on the in-place mutation stays with the front-end), Node-derived grid tests, re-emitted corpus (`VisibleFields`), and `VisibleFields.lean` re-based: `SortSpec` and the `hs` arguments removed.

## Acceptance criteria

- [ ] `grep -rn "ext_es_Array_prototype_sort" lean/TsLeanCorpus` finds no hit; `unionFields` builds and `VisibleFields.lean` has no hypothesis argument
- [ ] Node grid for the comparator-less string sort (astral vs BMP-high witness `"😀" < "～"`)
- [ ] `pnpm check` exits 0

## Out of scope

- `Set#add/delete` and `Map` opaque externals.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
