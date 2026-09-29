---
id: T-P2-19
title: "Proof port E re-run: RolePermissions, RulePolicyMutual, ChainSafety over the emitted recursive corpus"
phase: P2
lane: translate
status: done
owner: omp-proof-19
claimed_at: 2026-09-29T00:00:00Z
size: M
priority: normal
depends_on: [T-P2-11e, T-P0-29]
human_gate: null
touches:
  - "proof/TsLeanProofs/RolePermissions.lean"
  - "proof/TsLeanProofs/RulePolicyMutual.lean"
  - "proof/TsLeanProofs/ChainSafety.lean"
  - ".plan/reports/P2-proof-port/T-P2-19.md"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
ccr: null
---

# T-P2-19 — Proof port E re-run

> **Status:** `done` · **Size:** M · **Lane:** translate
> **Depends on:** [T-P2-11e](T-P2-11e-proof-port-e.md) (which found every declaration refused), [T-P0-29](../../P0-front-end/tasks/T-P0-29-recursive-named-types.md)

## Goal

Prove the 21 legacy theorems (RolePermissions 7, RulePolicyMutual 8, ChainSafety 6) over the emitted definitions once T-P0-29 lands them, following the per-theorem plan in `.plan/reports/P2-proof-port/T-P2-11e.md` ("Plan once unblocked"), with the same honesty rules as T-P2-11b (named satisfiable hypotheses for `ext_*`, coarse shape types, `partial_fixpoint` totality recorded, no axioms).

## Acceptance criteria

- [x] `~/.elan/bin/lake build TsLeanProofs` and `node scripts/check-lean-axioms.mjs TsLeanProofs` exit 0
- [x] every legacy theorem listed in the report with status proved / restated / blocked (reason)
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-reviewer · state after T-P0-29 (todo, now eligible)
- Unblocked: T-P0-29 is merged; all 11 functions are extracted and build: `role-permissions#flattenPermissions`, `#roleNames` (`partial_fixpoint` over `TsLean.Array.mapM` and `TsLean.Array.flat`; the library's `monotone_mapM` is what lets them be `partial_fixpoint`); `policy-trees#evalChain` (`partial_fixpoint`, narrowing through `t.getDM failModel`); `rule-policy-mutual#hasRole`, `#not`, `#allOf`, `#rules`, `#makeRule`, `#ruleEffect`, `#isRules`, `#ruleCount` (non-recursive; `Union_Policy` is a real `inductive` in one `mutual` block with `Record_Rule`, helpers `Union_Policy.tsTag` and `tsAs_<Tag>`). `Record_Rule` now has both fields (`condition`, `effect`), so the T-P0-28 dropped-field obstacle (B2) is gone.
- Remaining obstacles and notes for the prover: (D1) `partial_fixpoint` gives an unfolding equation, not a computation rule (`decide`/`rfl` do not work; `#eval` does); total-form legacy theorems need an "inherited results are ok" premise, cyclic `RNode` graphs are not Lean values. (D2) Use JS comparison operators on `JsNum` (NaN), not `omega` trichotomy. (D3) Shape coarseness: `PolicyHasRole` is the shared shape `Shape_role_78e75285` (`abbrev`), `PChain.op` is any string; state tag facts through `Union_Policy.tsTag` / constructors, never through a record's Lean type. There is no `BEq` on the recursive records or the union (`===` is identity, T-M0-08): state equalities as constructor/field equalities. `ruleCount` and `isRules` need `tsAs_Rules` to be `some` after the tag test (a `getDM failModel` that never fires on a matching tag). Array callbacks in the two role-permissions functions are the facade (`mapM`, `flat`), not `ext_es_ReadonlyArray_*` externals, so no `FindSpec`-style hypothesis is needed there; the T-P2-11b-style hypotheses remain for non-recursive functions elsewhere (T-P2-22 lifts that).
- Depends: [T-P2-11e, T-P0-29] both done; front matter unchanged (no new blocker).

### 2026-09-29 · omp-proof-19 · claimed → review
- Did: proved/restated all 21 legacy theorems over the emitted RolePermissions (flattenPermissions/roleNames, partial_fixpoint via facade mapM/flat), RulePolicyMutual (8 non-recursive functions over the `Union_Policy` inductive) and PolicyTrees (evalChain, partial_fixpoint, JS `<=`/`<`/`===` on JsNum). Also proved totality of the two role functions on Lean values (cyclic TS graphs are not Lean values) and `evalChain_total_ints`. No external hypothesis; nothing blocked. Report: `.plan/reports/P2-proof-port/T-P2-19.md`.
- Acceptance: `lake build TsLeanProofs` -> Build completed successfully; `node scripts/check-lean-axioms.mjs TsLeanProofs` -> "32 source files, 314 declarations, clean" (the 3 new files add no axiom/sorry); `pnpm check` -> exit 0 (log `../pnpm-check-T-P2-19-run1.log`, load average 37-53 during the run, no timeouts).
- Refused declarations in the three fixtures: none (manifest `refused` has 0 entries for them).
- Open: none. shared file `proof/TsLeanProofs.lean` untouched (imports already present).

### 2026-09-29 · omp-reviewer · review → done (approved, merged ff-only)
- Read the STATEMENTS against the emitted Lean (`lean/TsLeanCorpus/Apps/{RolePermissions,RulePolicyMutual,PolicyTrees}.lean`). `Record_RNode` is a plain `structure` with `inherits : List Record_RNode` (nested inductive, no cyclic constructor), so the "inherited results are ok" premise really is unnecessary: `flattenPermissions_total`/`roleNames_total` are proved by strong induction on `sizeOf` (`termination_by sizeOf self`, `mapM_total`, the `partial_fixpoint` unfolding equation), `#print axioms` = `[propext, Classical.choice, Quot.sound]`, no sorry. The report and module docstring state that cyclic TS graphs (`a.inherits = [a]`) are unrepresentable, so the theorems say nothing about them (the legacy claim over ALL TS graphs is false there).
- Hypotheses: every premise is `JsNum.le/lt/strictEq b f = pure v`; `ChainSafety.hypotheses_satisfiable` proves each satisfiable (both truth values); `nan_breaks_trichotomy` + `two_gte_nan_denies`/`two_lt_nan_denies` cover NaN; no `omega` on `JsNum` remains (the two `omega` calls are on `Nat` sizeOf and on the `Int` payloads inside `le_false_of_lt`). `#print axioms` on key theorems: total theorems, `three_level_witness`, `chain_two_agrees_nested_or`, `evalChain_total_ints` = the three allowed axioms; `nan_breaks_trichotomy`, `hypotheses_satisfiable`, `le_false_of_lt` = `[propext]`.
- Re-ran: `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests` -> success; `check-lean-axioms` TsLean 1061 / TsLeanCorpus 1788 / TsLeanProofs 314 declarations, clean; `check-registries`, `check-links`, `check-ccr`, `check-dod-table`, `check-plan` -> 0; `gen-corpus-lean|gen-tsir-goldens|gen-lean-grids --check` twice each -> 0; per-module `lake build TsLeanCorpus.Apps.<M>` -> 47/47; `pnpm check` -> exit 0 (attempt 1, log `../rev-pnpm-check-19-a1.log`, load average 11-15, 3m20s, no timeout).
- Note for T-P2-22: `pure_inj` / `bind_eq_pure` (and `mapM_eq_pure`/`mapM_total` style helpers) are re-proved inside `RolePermissions.lean` and again in the T-P2-11c files; move them to `TsLean.Spec` (library) and delete the copies.
