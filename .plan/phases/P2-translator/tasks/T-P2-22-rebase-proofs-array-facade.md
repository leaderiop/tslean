---
id: T-P2-22
title: "Re-base the merged proofs on the monadic Array facade and interpret read-only array callbacks everywhere"
phase: P2
lane: translate
status: done
owner: omp-proof-22
claimed_at: 2026-09-29T14:51Z
size: M
priority: normal
depends_on: [T-P0-29, T-P2-21]
human_gate: null
touches:
  - "proof/TsLeanProofs/**"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/context.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLean/Spec.lean"
  - "packages/front/src/lower/context.ts"
  - "packages/front/src/registry/es.ts"
  - "packages/front/test/**"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/**"
  - "spec/**"
  - ".plan/reports/P2-proof-port/T-P2-22.md"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: []
ccr: CCR-EL-150
---

# T-P2-22 — Re-base proofs on the Array facade

## Goal

T-P0-29 interprets `ReadonlyArray` `map`/`filter`/`find`/`some`/`every`/`flat` (monadic facade, proven `partial_fixpoint` monotonicity) only inside directly recursive functions (`LowerContext.recursiveDecl`), because `SecurityLabel`, `EvaluatorKernels`, `CombiningAlgorithms` and `LabelLattice` mention 27 `ext_es_ReadonlyArray_*` opaque constants and interpreting every call breaks them (measured). Re-prove those statements over the facade (`TsLean.Array.everyM` … are definitions with lemmas, the ext hypotheses become theorems), then remove the rule so every modelled call is interpreted; mutually recursive functions through callbacks then work too.

## Acceptance criteria

- [x] no `ext_es_ReadonlyArray_*` constant is referenced by any proof; `LowerContext.recursiveDecl` and its gate are removed
- [x] `lake build TsLeanCorpus TsLeanProofs`, `check-lean-axioms` on both, `pnpm check` exit 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-reviewer · scope note
- T-P2-21's `meet_eq`, `meet_lower_bound_left/right` and `FilterSpec` (proof/TsLeanProofs/SecurityLabel.lean) mention `ext_es_ReadonlyArray_prototype_filter_52a44e9a` and are in scope; `join_*` does not. A mutually recursive function that recurses only through a callback currently emits Lean that fails `partial_fixpoint` monotonicity (opaque external); lifting the gate fixes it.

### 2026-09-29 · omp-reviewer · scope addition (from T-P2-19 / T-P2-11c review)
- Also in scope: the duplicated monadic helpers in the proof files (`pure_inj`, `bind_eq_pure` / `bind_eq_pure_iff` in RolePermissions, DecisionFold, PredicateAgreement, and `mapM_eq_pure` / `mapM_total` in RolePermissions): move them once into `TsLean.Spec` (library, with docstrings) and delete the copies. Acceptance addition: `grep -rn "theorem pure_inj\|theorem bind_eq_pure" proof/` finds no hit.

### 2026-09-29 · omp-proof-22 · in-progress → review
- Did: removed `LowerContext.recursiveDecl` and its gate (front `context.ts`, `module.ts`, `expr.ts`): every modelled `ReadonlyArray`/`Array` callback method lowers to `TsLean.Array.mapM/filterM/findM/someM/everyM/reduceM/flat` everywhere; mutual recursion through a callback now extracts as a `partial_fixpoint` (fixture `packages/translate/test/fixtures/callback-recursion`, real-Lean `#guard`s vs Node, control: the same program over an opaque `map` is rejected with the monotonicity error; the test failed before the change). Re-proved SecurityLabel, EvaluatorKernels, CombiningAlgorithms, LabelLattice over the facade: `EverySpec`, `FilterSpec`, `FindSpec`, `MapSpec`, `FindBoolSpec`, `ExtFindSpec`, `ExtFilterSpec` are gone; the statements are stated for every fault type `ε` (emitted functions no longer throw). Scope extension (reviewer list named `SetHasSpec`): `Set.prototype.has` / `ReadonlySet` got a registry entry and translator row (`JsSet.has`, `hasM` over numbers, argument wrapped in the key of the element type; record/union element sets stay the opaque external), which removes `SetHasSpec` (fixture `set-has`, `#guard`s vs Node). Moved `pure_inj`, `bind_eq_pure_iff`, `Pw`, `Pw.imp`, `mapM_eq_pure`, `mapM_total` into `TsLean.Spec` (additions only; `pure_inj` is deliberately NOT a global simp lemma: making it one broke `ChainSafety`, found by `pnpm check`; DecisionFold/PredicateAgreement use `attribute [local simp]`). `simplify` is now `#guard`-evaluable (11 guards).
- Acceptance: `grep -rn "ext_es_" proof` 0 hits; `grep -rn "theorem pure_inj\|theorem bind_eq_pure" proof` 0 hits; `lake build TsLeanCorpus.Apps.<M>` 47/47; `lake build TsLean TsLeanProofs` ok; `check-lean-axioms` TsLeanCorpus/TsLeanProofs/TsLean clean; `#print axioms` of the 76 changed theorems: propext/Classical.choice/Quot.sound only; generators `--check` twice byte-identical; `pnpm tsc -p packages/tsconfig.json` 0; `pnpm check` exit 0 (1534 vitest tests); spec check-registries/links/ccr ok. Node commands: `node --experimental-strip-types` on `callback-recursion/input.ts`, `set-has/input.ts`, `fixtures/apps/simplify-policy.ts`.
- Evidence: `.plan/reports/P2-proof-port/T-P2-22.md` (before/after pp.all classification of every changed theorem: 623 declarations identical, 81 changed, 73 removed, 8 added incl. equation lemmas).
- Status changes: none (manifest unchanged; 8 corpus modules re-emitted: CombiningAlgorithms, EvaluatorKernels, FieldPathProject, LabelLattice, LedgerService, PaymentService, SecurityLabel, SimplifyPolicy; all build). Emitted `{ε : Type}` instead of `TslValue` for their non-throwing functions.
- Open (residual, not done): `ReadonlyArray#slice/concat/includes/indexOf` have no registry owner (only `Array#` forms), so a read-only `slice` stays an opaque external (`ext_es_ReadonlyArray_prototype_slice_*`, and `every` with an index callback); no proof references them. Set#add/delete and Map methods remain opaque externals (out of scope).

### 2026-09-29 · omp-reviewer · review → done
- Reviewed, rebased on main 12afced, merged ff-only (CCR-EL-150 unique, README 1.151 -> 1.152, no task-id collision).
- Independent statement audit (own pp.all dump of every TsLeanProofs declaration, main lean sources vs branch, via a `run_cmd` over the environment; 406 non-auxiliary declarations after, 454 before): 321 identical, 81 changed, 52 removed (the 8 Spec hypotheses, local reference findM/mapM'/everyM, duplicated pure_inj/bind_eq_pure_iff/Pw/mapM lemmas and their generated equation lemmas), 4 added. A normaliser strips only leading binders whose type is a `*Spec` constant (with or without an `ε`/`TslValue` argument), maps `TslValue` to the bound `ε`, drops the explicit `ε` argument of corpus constants and renames the moved `Pw`; 68 of the 81 changed statements are then textually identical (no conclusion changed, no hypothesis added, every dropped hypothesis is a `*Spec`). The remaining 13 were read one by one: 2 are alpha-renaming of the auxiliary equation lemmas `compareLabels.eq_1`/`labelDominates.eq_1` (bound variable indices shift because the emitted body lost a call); `scalarDominates` is a proof-file def that became `{ε}`-generic and `scalar_defect_allows_incomparable` follows it; `everyM_pure` and the two `findM_pure` are the same statement about the facade function (`TsLean.Array.everyM/findM f xs`, callback first) instead of the byte-identical local reference recursion (`everyM xs p`, `findM xs p`, verified against the old source); the six LabelLattice `find_*` / `covers_single_true` / `mem_of_find_ne_none` differ only by `ext_..._find xs p` becoming `TsLean.Array.findM p xs`, exactly the equality the dropped `ExtFindSpec` asserted (`ExtFindSpec`, `ExtFilterSpec`, `FilterSpec` and the rest each equated the external with `TsLean.Array.*M` or with the identical local reference). Classification of the 76 changed theorems: 65 hypothesis discharged and/or generalised ε := TslValue (old statement is the instance of the new one, `hf/hl`/`hE/hH/hF` dropped, conclusion identical), 11 retargeted-equivalent (findM/everyM/mapM references, `Pw` moved to `TsLean.Spec`, ε-generalisation only), 0 with a changed conclusion, 0 with an added hypothesis, 0 whose dropped hypothesis is not derived (the proofs build with no hypothesis). The implementer's count of 81 changed includes 5 defs/eq lemmas, consistent with the above.
- Axioms: own `collectAxioms` over all 534 theorems of TsLeanProofs and TsLeanCorpus: only propext / Classical.choice / Quot.sound; `check-lean-axioms` TsLean 1095, TsLeanCorpus 1778, TsLeanProofs 367 clean; no sorry/native_decide/axiom outside docstrings. `pure_inj` is a plain theorem in `TsLean.Spec` (not simp); proof files use `attribute [local simp] TsLean.Spec.pure_inj`; no set_option/maxHeartbeats/implemented_by in the diff.
- Facade faithfulness (scratch `#guard`s, one negative control that fails): `everyM`/`someM`/`findM` short-circuit left to right (a faulting element after the deciding one is never reached; a faulting element before it faults), empty array `true`/`false`/`none`, `filterM`/`mapM` fault on any element and keep order; the callback receives the element only (front end refuses index-taking callbacks). `Array.lean` is untouched by this task.
- Callback-recursion fixture: mutual recursion through `map`/`some` extracts with 0 externals and Lean accepts `partial_fixpoint`; the control (`mapM` replaced by an opaque `extMap`) is rejected by Lean with a monotonicity error; a wrong guard fails. Set#has row: string/boolean sets pure `JsSet.has`, number sets `hasM` (fault on erased frac, consistent with T-P1-21), record-element sets stay the opaque external (tested).
- Commands (branch, load average 4-11 from unrelated processes, no timeouts): `pnpm check` exit 0 (2m44s, 1788 tests, attempt 1); `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-lean-grids --check` twice byte-identical (48 / 97 / grid); `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests` ok; per-module `lake build TsLeanCorpus.Apps.<M>` 47/47; check-registries/links/ccr/dod-table exit 0; `check-plan` valid; `pnpm tsc -p packages/tsconfig.json` 0. Manifest unchanged; corpus diff limited to the 8 modules plus External.lean and one source map.
