---
id: T-P2-30
title: "Interpret ReadonlyArray#every/some with an index callback and ReadonlyArray#slice through the facade, and drop the FieldPathShape hypotheses ExtEvery/ExtSlice"
phase: P2
lane: translate
status: done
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
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
  - ".plan/reports/P2-proof-port/T-P2-30.md"
kpis: [TSL-S2, TSL-E3]
adrs: [ADR-EL-011]
evidence: []
ccr: CCR-EL-175
---

# T-P2-30 — index-callback `every`/`some` and `slice` are facade calls, not externals

> **Status:** `done` · **Size:** M · **Lane:** translate
> **Depends on:** [T-P2-11i](T-P2-11i-proof-port-i.md) (the named premises), [T-P2-22](T-P2-22-rebase-proofs-array-facade.md) (the facade for index-free callbacks)

## Goal

`fixtures/apps/field-path-shape.ts` (`samePath`, `isStrictPrefix`: `a.every((segment, i) => segment === b[i])`; `shapeOf`: `segments.slice(0, -1)`) emits `ext_es_ReadonlyArray_prototype_every_6b4deab0` and `ext_es_ReadonlyArray_prototype_slice_06b01382`, both `opaque`, so every T-P2-11i FieldPathShape theorem that reaches them carries the named premises `ExtEvery` / `ExtSlice` (`proof/TsLeanProofs/FieldPathShape.lean`; both proved satisfiable there). The facade already has `TsLean.Array.slice` (the reference `ExtSlice` names) and the monadic `everyM`/`someM`, which pass no index. Add index-passing variants (JS passes `(element, index)`, the index as `JsNum.int k`), register `every`/`some`/`slice` as interpreted for these shapes, regenerate the corpus, and delete `ExtEvery`, `ExtSlice`, `everyFrom` (the reference semantics becomes the library function) and the `hE`/`hS` arguments of the theorems, as T-P2-22 did for index-free callbacks.

## Acceptance criteria

- [x] `grep -rn "ext_es_ReadonlyArray_prototype_every\|ext_es_ReadonlyArray_prototype_slice" lean/TsLeanCorpus/Apps/FieldPathShape.lean` finds no hit; `External.lean` loses the constants when no other module uses them
- [x] every T-P2-11i FieldPathShape theorem is re-proved without `ExtEvery`/`ExtSlice`; `compareShapes_nan_symm_fails` and `compareShapes_nan_reach_refl` are kept
- [x] Node-derived grid for the index-passing `every`/`some` (empty array, early exit, index values, a faulting callback)
- [x] `~/.elan/bin/lake build TsLeanCorpus TsLeanProofs TsLean.Tests`, `node scripts/check-lean-axioms.mjs TsLeanProofs`, `pnpm check` exit 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-reviewer · created
- Filed by the T-P2-11i reviewer: the implementer's report suggested this but did not file it, so the two hypotheses had no owner. It does not gate T-P2-EXIT (no theorem is blocked, all are proved under satisfiable named premises); the P2 exit report must list `ExtEvery`/`ExtSlice` among assumptions until this task is done.

### 2026-09-30T17:30Z · claude-impl-p230 · in-progress → review
- Did (CCR-EL-175; EL-COMP-014 1.5, spec README 1.174):
  - `lean/TsLean/Array.lean`: index-passing walks `mapIdxFromM`/`filterIdxFromM`/`findIdxFromM`/`someIdxFromM`/`everyIdxFromM`/`reduceIdxFromM` (callback gets `JsNum.int k`, same order, short-circuit, one call per visited element and fault propagation as the index-free forms) and their `…IdxM` forms (start 0); `@[partial_fixpoint_monotone]` lemmas for all 12; pure-callback spec lemmas `…IdxFromM_pure` (over `zipIdx`; `everyIdxFromM_pure` is T-P2-11i's `everyFrom_pure`, generalised to every ε). `lean/TsLean/Tests/Array.lean`: one compiled `partial_fixpoint` per `…IdxM` (EL-COMP-014 §9); removing `monotone_everyIdxM`'s attribute breaks it (checked).
  - Front (`lower/expr.ts`, confined to `callbackShapeRejection` and `typedShapeRejection`): a callback of 1 or 2 params (`reduce`: 2 or 3) is admitted; its TSIR type must be `fn` with the index param typed exactly `num` (an optional index is `number | undefined` → external); the array param, rest params and `thisArg` stay external. New: a predicate (`filter`/`find`/`some`/`every`) must return `bool`: JS tests truthiness, and before this change `xs.some(x => x)` reached the Boolean row and failed to elaborate (loud). Corpus unaffected by this rule (regenerated byte-identical except FieldPathShape).
  - Registry `lib:es/ReadonlyArray#prototype.{slice,concat,includes,indexOf}` (modelled); translator rows for those (slice's absent-bound fill and includes/indexOf equality now match both owners) and `INDEX_CALLBACK_ROWS` chosen by the callback's arity (`everyIdxM cb xs`, `reduceIdxM cb init xs`).
  - Scope note: the task named `every`/`some`/`slice`; I did `map`/`filter`/`find`/`reduce` with an index and the read-only `concat`/`includes`/`indexOf` in the same change. They share the rows, the front check and the grid, and T-P2-22 had listed them as residuals with no owner.
  - Grid `scripts/grids/array.mjs`: 472 index-callback rows. Each row runs the JS callback in Node: 3 predicates × {every, some, find, filter} × 10 arrays × (no throw + a throw at each position), plus `map` index values, `map` with throws, and `reduce` index lists and sums. A throw is asserted exactly when Node reaches that position, so the visited positions and call count are Node's; `nonIntegral` rows are justified by the JS side, where a frac element is compared with an int index. 19 new `slice` rows cover `(0,-1)` on [], [1] and [1..4], negative/out-of-range/±Infinity/NaN/-0/2^60/−2^60 bounds and a frac end. GridArray has 1311 guards. Mutations caught: `everyIdxFromM` without short-circuit fails 3 guards, and an index shifted by one in `someIdxFromM` fails 3.
  - Corpus: only `FieldPathShape` changes. It calls `everyIdxM`/`slice` and is generic `{ε}`; oracle uses `(ε := Empty)`; `External.lean` loses both constants. TSIR golden `apps__field-path-shape` drops its `slice` external. Generated with the generators; the digest was written by `verify --digest`.
  - `proof/TsLeanProofs/FieldPathShape.lean`: `ExtEvery`, `ExtSlice`, `everyFrom`, `extEvery_satisfiable`, `extSlice_satisfiable`, `everyFrom_pure` and every `hE`/`hS` are removed; `everyFrom_cb` becomes `everyIdxFromM_cb`. Every statement now holds for all ε. `compareShapes_nan_symm_fails` and `compareShapes_nan_reach_refl` are kept.
- Statement audit (report `.plan/reports/P2-proof-port/T-P2-30.md`): pp.all dump of every FieldPathShape declaration before and after gives 7 identical, 28 changed, 12 removed (incl. aux eq/match lemmas), 1 added. The normaliser drops the `hE`/`hS` binders, maps ε to TslValue and drops the explicit ε arg of corpus constants; after it, all 28 are textually identical (0 conclusions changed, 0 hypotheses added). A scratch file re-elaborates every old statement (pp.all, hypotheses dropped, at `ε := TslValue`) and closes each with `@new TslValue`: 0 errors, and a flipped-conclusion control fails. Another scratch proves the verbatim `everyFrom` equals `everyIdxFromM` and closes the old `everyFrom_pure`/`everyFrom_cb`. Axioms (own `collectAxioms`, 137 theorems of FieldPathShape and TsLean.Array): propext/Classical.choice/Quot.sound only.
- PROVEN 589 → 586. Removed: `extEvery_satisfiable`, `extSlice_satisfiable`, `everyFrom_pure` (now the library `everyIdxFromM_pure`, which the report does not count), `everyFrom_cb`. Added: `everyIdxFromM_cb`. External-hypothesis theorems 41 → 20 (21 discharged); no-declaration theorems 119 → 116; `h:…ExtEvery`/`h:…ExtSlice` leave the register.
- Tests: new `packages/translate/test/array-index-callbacks.test.ts` (fixture `packages/translate/test/fixtures/array-index-callbacks/`).
  - About 1900 emitted-Lean `#guard` rows, with expected values from running the fixture in Node: FieldPathShape's `samePath`/`isStrictPrefix`, every index method (literal and named callbacks), throw-at-position `every`/`some` (ε = TslValue), recursion through `someIdxM`, read-only `slice` in 3 argument forms × 11×11 bounds, `concat`, `includes`/`indexOf` with NaN/−0, and justified frac rows.
  - Control: an index shifted by one and a throw beyond the short-circuit point are both rejected.
  - Shapes: array param, optional index, `thisArg`, `reduce` with array and non-boolean predicates stay external; rest is refused E101; a counting callback (captured `let` write) is refused E302.
  - Red before: with main's `packages/front/src` + `packages/translate/src`, 2 of 3 tests fail; green after.
  - Front tests updated to the new modelled shapes: `block-lambda` (`mapTwo`/`mapLiteralTwo`/`reduceTriple`/`reduceLiteralTriple` are now facade), `lower-expr` (plus a new fixture fn `everyWithArray` that keeps the extCall-receiver check), and `origin` (registry list).
  - `verify.test.ts`: the `ExtEvery`/`ExtSlice` rows are dropped. The external-attribution probe now uses `ext_es_NumberConstructor_isNaN` / `NumberGuardErasure.clampDepth`, because the corpus no longer calls `every`.
- Acceptance:
  - `grep -rn "ext_es_ReadonlyArray_prototype_every\|ext_es_ReadonlyArray_prototype_slice" lean/TsLeanCorpus` → no hit (External.lean included).
  - `grep -n "ExtEvery\|ExtSlice\|(hE\|(hS" proof/TsLeanProofs/FieldPathShape.lean` → only the docstring history line.
  - Node grid → 472 index rows; `lake build TsLean.Tests.GridArray` ok.
  - `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → 241 jobs ok.
  - `check-lean-axioms` TsLean / TsLeanCorpus / TsLeanProofs / TsLean.Examples / TsLeanCorpus.Oracle → clean.
  - `pnpm check` → exit 0 (158 files, 4246 tests; second run). The first run failed only on the stale `verify.test.ts` probe, which was then fixed.
- Other commands:
  - `pnpm tsc -p packages/tsconfig.json` → 0.
  - `gen-corpus-lean`/`gen-tsir-goldens`/`gen-lean-grids`/`gen-loop-examples`/`gen-lean-tokens --check` → 0.
  - `pnpm ts-lean verify --gate --report <scratch> --digest packages/cli/test/golden/corpus.report.digest.json` → pass, 586 PROVEN, digest unchanged on rerun.
  - `check-registries`/`check-links`/`check-ccr`/`check-dod-table` → 0.
  - `node scripts/check-plan.mjs` → 0 (1 warning: spec/README.md overlap with T-P2-12, which is the append-only Change History cell).
- Touches added: `lean/TsLean/Tests/Array.lean`, `packages/front/test/{origin,block-lambda,lower-expr}.test.ts`, `packages/front/test/fixtures/expr/input.ts`. `lean/TsLean/Spec.lean` is listed but untouched.
- Residual:
  - `spec/components/013-tsl-report.md` §… still names `ExtEvery`/`ExtSlice` (like `SortSpec`, T-P2-29) as example external hypotheses. That is a stale example only; 013 is outside touches.
  - A callback with a default index param `(x, i = 0)` is refused TSL-E230 (lambda default params, pre-existing), not lowered.
  - The callback's third `array` argument stays the opaque external.

### 2026-09-30T19:10Z · claude-reviewer-p230 · review → done
- Verdict: approved. Rebased onto main twice (4ae5596c, then f5711644, plan-only); spec/README Change History conflict resolved append-only, T-P2-30's entry renumbered 1.176 after T-P2-12's 1.175.
- Probes (scratch project extracted, translated, elaborated and `#guard`-evaluated in Lean against Node; 108 rows, all equal; a control that shifts 4 expected values fails):
  - `reduce((a, x, i) => ..., init)`: the index starts at 0 with an initial value. `reduce` without an initial value stays the external (args ≠ 2), so the JS "index starts at 1" and empty-array TypeError cases are never modelled.
  - `find`/`map`/`filter`/`reduce` with an index and a throwing callback: the throw happens at exactly Node's position.
  - The callback type is an alias (`type Pred = (x, i) => boolean`): still modelled, correct.
  - `x > i && y` (boolean): modelled. `(x || i) as unknown as boolean`: E101. `xs.filter(Boolean)`: E213. An `any` predicate: E100. `unknown`: E101. `number`-valued predicates (`truthyIndex`/`truthyValue` in the branch's test): opaque external. No non-boolean result reaches a boolean row.
  - `concat` of `number[][]` with `number[][]`: `++` (spreads one level), agrees with Node. `concat(scalar)`: external. `includes` over strings: external. `slice(b?)`: external.
  - Purity: a callback that mutates the receiver (`xs.push` / `xs[i+1] = 0`) or a captured array is refused (E313 / E302), so the index is always the position in the unchanged receiver.
  - The index is always an integer in `[0, length)`. The `nonIntegral` rows come only from a `frac` ELEMENT compared with the index (`1.5 < i`), which is correct.
  - NaN/−0 for `includes` vs `indexOf` are covered by the e2e test (keys `0, −0, 1, NaN, ∞, 9` over rows that contain NaN, ±∞ and 0) and by the existing SEARCH grid.
  - `slice` bounds cover fractional (nonIntegral), NaN, −0, ±∞ and ±2^60.
- Scope expansion (map/filter/find/reduce with an index, read-only concat/includes/indexOf): each is gridded against Node (grid rows and/or the e2e test's Node-computed guards).
- Red-before re-checked: with main's `packages/{front,translate}/src`, `array-index-callbacks.test.ts` fails 2 of 3.
- PROVEN accounting re-checked from the gate report: 586 PROVEN, 20 under external hypotheses (all `NumberGuardErasure`). No FieldPathShape theorem has an external hypothesis (only premises). The diff removes `hE`/`hS` from exactly 21 theorems. Removed: `extEvery_satisfiable`, `extSlice_satisfiable`, `everyFrom_pure`, `everyFrom_cb`. Added: `everyIdxFromM_cb`. That is −3. The kept `compareShapes_nan_symm_fails`/`_nan_reach_refl` statements differ only by `(ε := ε)` (spot-checked 3 statements). The `verify.test.ts` probe still tests attribution meaningfully: every closed or wrapped hypothesis must list exactly `ext_es_NumberConstructor_isNaN_0da01d74`, and `clampDepth` reaches it.
- Review fixes: `spec/components/013-tsl-report.md` revision 1.3 (CCR-EL-175; no in-flight task touches it) no longer names the stale `ExtEvery`/`ExtSlice`/`SortSpec`. Its closed-hypothesis example is now `∀ a, clampDepth a = pure a`. Added to touches; spec/README 1.176 cites it.
- Filed: T-P0-66. `function (this: void, x, i)` callbacks (and any function expression with a `this` parameter) are extracted with `this` as a real lambda parameter, and the emitted Lean does not elaborate. This is pre-existing and loud, not a wrong answer.
- Commands (final branch):
  - `pnpm check` → 0 (163 files, 4291 tests). A first run hit two 5 s timeouts in the untouched `packages/cli/test/extract.test.ts` at load average ≈ 100; that file passes 9/9 alone, and the full rerun is green.
  - `pnpm tsc -p packages/tsconfig.json` → 0.
  - gen-corpus-lean/gen-tsir-goldens/gen-lean-grids/gen-loop-examples/gen-lean-tokens `--check` → 0.
  - `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → 241 jobs ok.
  - check-lean-axioms on TsLean/TsLeanCorpus/TsLeanProofs/TsLean.Examples/TsLeanCorpus.Oracle → 0.
  - `ts-lean verify --gate --digest` → pass, 586 PROVEN, digest unchanged.
  - check-registries/links/ccr/dod-table → 0; check-plan → 0.
- T-P2-55 (claimed, not merged): whichever of T-P2-55/T-P2-30 merges second regenerates corpus, goldens and digest. T-P2-30 merges first, so T-P2-55 must rebase and regenerate.
