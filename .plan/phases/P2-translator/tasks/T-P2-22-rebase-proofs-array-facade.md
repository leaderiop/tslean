---
id: T-P2-22
title: "Re-base the merged proofs on the monadic Array facade and interpret read-only array callbacks everywhere"
phase: P2
lane: translate
status: review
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
