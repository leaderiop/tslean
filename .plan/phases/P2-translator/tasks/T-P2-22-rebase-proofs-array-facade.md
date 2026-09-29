---
id: T-P2-22
title: "Re-base the merged proofs on the monadic Array facade and interpret read-only array callbacks everywhere"
phase: P2
lane: translate
status: in-progress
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

- [ ] no `ext_es_ReadonlyArray_*` constant is referenced by any proof; `LowerContext.recursiveDecl` and its gate are removed
- [ ] `lake build TsLeanCorpus TsLeanProofs`, `check-lean-axioms` on both, `pnpm check` exit 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-reviewer · scope note
- T-P2-21's `meet_eq`, `meet_lower_bound_left/right` and `FilterSpec` (proof/TsLeanProofs/SecurityLabel.lean) mention `ext_es_ReadonlyArray_prototype_filter_52a44e9a` and are in scope; `join_*` does not. A mutually recursive function that recurses only through a callback currently emits Lean that fails `partial_fixpoint` monotonicity (opaque external); lifting the gate fixes it.

### 2026-09-29 · omp-reviewer · scope addition (from T-P2-19 / T-P2-11c review)
- Also in scope: the duplicated monadic helpers in the proof files (`pure_inj`, `bind_eq_pure` / `bind_eq_pure_iff` in RolePermissions, DecisionFold, PredicateAgreement, and `mapM_eq_pure` / `mapM_total` in RolePermissions): move them once into `TsLean.Spec` (library, with docstrings) and delete the copies. Acceptance addition: `grep -rn "theorem pure_inj\|theorem bind_eq_pure" proof/` finds no hit.
