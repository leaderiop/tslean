---
id: T-P2-30
title: "Interpret ReadonlyArray#every/some with an index callback and ReadonlyArray#slice through the facade, and drop the FieldPathShape hypotheses ExtEvery/ExtSlice"
phase: P2
lane: translate
status: in-progress
owner: claude-impl-p230
claimed_at: 2026-09-30T16:00Z
size: M
priority: normal
depends_on: [T-P2-11i, T-P2-22]
human_gate: null
touches:
  - "lean/TsLean/Array.lean"
  - "lean/TsLean/Spec.lean"
  - "lean/TsLean/Tests/GridArray.lean"
  - "lean/TsLean/Tests/Array.lean"
  - "scripts/grids/array.mjs"
  - "packages/front/src/registry/es.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/origin.test.ts"
  - "packages/front/test/block-lambda.test.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/fixtures/expr/input.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/array-index-callbacks.test.ts"
  - "packages/translate/test/fixtures/array-index-callbacks/**"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "proof/TsLeanProofs/FieldPathShape.lean"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "spec/components/014-jsarray-semantics.md"
  - "spec/README.md"
  - ".plan/reports/P2-proof-port/T-P2-30.md"
kpis: [TSL-S2, TSL-E3]
adrs: [ADR-EL-011]
evidence: []
ccr: CCR-EL-175
---

# T-P2-30 — index-callback `every`/`some` and `slice` are facade calls, not externals

> **Status:** `todo` · **Size:** M · **Lane:** translate
> **Depends on:** [T-P2-11i](T-P2-11i-proof-port-i.md) (the named premises), [T-P2-22](T-P2-22-rebase-proofs-array-facade.md) (the facade for index-free callbacks)

## Goal

`fixtures/apps/field-path-shape.ts` (`samePath`, `isStrictPrefix`: `a.every((segment, i) => segment === b[i])`; `shapeOf`: `segments.slice(0, -1)`) emits `ext_es_ReadonlyArray_prototype_every_6b4deab0` and `ext_es_ReadonlyArray_prototype_slice_06b01382`, both `opaque`, so every T-P2-11i FieldPathShape theorem that reaches them carries the named premises `ExtEvery` / `ExtSlice` (`proof/TsLeanProofs/FieldPathShape.lean`; both proved satisfiable there). The facade already has `TsLean.Array.slice` (the reference `ExtSlice` names) and the monadic `everyM`/`someM`, which pass no index. Add index-passing variants (JS passes `(element, index)`, the index as `JsNum.int k`), register `every`/`some`/`slice` as interpreted for these shapes, regenerate the corpus, and delete `ExtEvery`, `ExtSlice`, `everyFrom` (the reference semantics becomes the library function) and the `hE`/`hS` arguments of the theorems, as T-P2-22 did for index-free callbacks.

## Acceptance criteria

- [ ] `grep -rn "ext_es_ReadonlyArray_prototype_every\|ext_es_ReadonlyArray_prototype_slice" lean/TsLeanCorpus/Apps/FieldPathShape.lean` finds no hit; `External.lean` loses the constants when no other module uses them
- [ ] every T-P2-11i FieldPathShape theorem is re-proved without `ExtEvery`/`ExtSlice`; `compareShapes_nan_symm_fails` and `compareShapes_nan_reach_refl` are kept
- [ ] Node-derived grid for the index-passing `every`/`some` (empty array, early exit, index values, a faulting callback)
- [ ] `~/.elan/bin/lake build TsLeanCorpus TsLeanProofs TsLean.Tests`, `node scripts/check-lean-axioms.mjs TsLeanProofs`, `pnpm check` exit 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-reviewer · created
- Filed by the T-P2-11i reviewer: the implementer's report suggested this but did not file it, so the two hypotheses had no owner. It does not gate T-P2-EXIT (no theorem is blocked, all are proved under satisfiable named premises); the P2 exit report must list `ExtEvery`/`ExtSlice` among assumptions until this task is done.
