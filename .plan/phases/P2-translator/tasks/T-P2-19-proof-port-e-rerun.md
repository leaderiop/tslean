---
id: T-P2-19
title: "Proof port E re-run: RolePermissions, RulePolicyMutual, ChainSafety over the emitted recursive corpus"
phase: P2
lane: translate
status: claimed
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

> **Status:** `todo` · **Size:** M · **Lane:** translate
> **Depends on:** [T-P2-11e](T-P2-11e-proof-port-e.md) (which found every declaration refused), [T-P0-29](../../P0-front-end/tasks/T-P0-29-recursive-named-types.md)

## Goal

Prove the 21 legacy theorems (RolePermissions 7, RulePolicyMutual 8, ChainSafety 6) over the emitted definitions once T-P0-29 lands them, following the per-theorem plan in `.plan/reports/P2-proof-port/T-P2-11e.md` ("Plan once unblocked"), with the same honesty rules as T-P2-11b (named satisfiable hypotheses for `ext_*`, coarse shape types, `partial_fixpoint` totality recorded, no axioms).

## Acceptance criteria

- [ ] `~/.elan/bin/lake build TsLeanProofs` and `node scripts/check-lean-axioms.mjs TsLeanProofs` exit 0
- [ ] every legacy theorem listed in the report with status proved / restated / blocked (reason)
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-reviewer · state after T-P0-29 (todo, now eligible)
- Unblocked: T-P0-29 is merged; all 11 functions are extracted and build: `role-permissions#flattenPermissions`, `#roleNames` (`partial_fixpoint` over `TsLean.Array.mapM` and `TsLean.Array.flat`; the library's `monotone_mapM` is what lets them be `partial_fixpoint`); `policy-trees#evalChain` (`partial_fixpoint`, narrowing through `t.getDM failModel`); `rule-policy-mutual#hasRole`, `#not`, `#allOf`, `#rules`, `#makeRule`, `#ruleEffect`, `#isRules`, `#ruleCount` (non-recursive; `Union_Policy` is a real `inductive` in one `mutual` block with `Record_Rule`, helpers `Union_Policy.tsTag` and `tsAs_<Tag>`). `Record_Rule` now has both fields (`condition`, `effect`), so the T-P0-28 dropped-field obstacle (B2) is gone.
- Remaining obstacles and notes for the prover: (D1) `partial_fixpoint` gives an unfolding equation, not a computation rule (`decide`/`rfl` do not work; `#eval` does); total-form legacy theorems need an "inherited results are ok" premise, cyclic `RNode` graphs are not Lean values. (D2) Use JS comparison operators on `JsNum` (NaN), not `omega` trichotomy. (D3) Shape coarseness: `PolicyHasRole` is the shared shape `Shape_role_78e75285` (`abbrev`), `PChain.op` is any string; state tag facts through `Union_Policy.tsTag` / constructors, never through a record's Lean type. There is no `BEq` on the recursive records or the union (`===` is identity, T-M0-08): state equalities as constructor/field equalities. `ruleCount` and `isRules` need `tsAs_Rules` to be `some` after the tag test (a `getDM failModel` that never fires on a matching tag). Array callbacks in the two role-permissions functions are the facade (`mapM`, `flat`), not `ext_es_ReadonlyArray_*` externals, so no `FindSpec`-style hypothesis is needed there; the T-P2-11b-style hypotheses remain for non-recursive functions elsewhere (T-P2-22 lifts that).
- Depends: [T-P2-11e, T-P0-29] both done; front matter unchanged (no new blocker).
