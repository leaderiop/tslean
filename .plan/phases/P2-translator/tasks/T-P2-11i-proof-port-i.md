---
id: T-P2-11i
title: "Proof port: MatcherEval, MatcherRefs, FieldPathShape"
phase: P2
lane: translate
status: done
owner: omp-proof-C
claimed_at: 2026-09-29T15:42Z
size: M
priority: normal
depends_on: [T-P2-13, T-P1-10]
human_gate: null
touches:
  - "proof/TsLeanProofs/MatcherEval.lean"
  - "proof/TsLeanProofs/MatcherRefs.lean"
  - "proof/TsLeanProofs/FieldPathShape.lean"
  - ".plan/reports/P2-proof-port/T-P2-11i.md"
  - ".plan/phases/P2-translator/tasks/T-P2-30-array-index-callbacks-slice-interpreted.md"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
---

# T-P2-11i — Proof port: MatcherEval, MatcherRefs, FieldPathShape

> **Status:** `done` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-13](T-P2-13-proofs-scaffold.md), [T-P1-10](../../P1-lean-core/tasks/T-P1-10-fixpoint-reasoning.md)
> **Unblocks:** [T-P2-EXIT](T-P2-EXIT-p2-exit.md)

## Goal

Each legacy theorem in **MatcherEval, MatcherRefs, FieldPathShape** (20 theorems) has a counterpart in `proof/TsLeanProofs/<Name>.lean` over the generated `TsLeanCorpus` model, proved through `TsLean.Spec`, **or** is documented as obsolete in `.plan/reports/P2-proof-port/T-P2-11i.md` with the reason and (for Nat artefacts) the divergence witness.

## Why

The pilot's evidence must survive the model change. Re-proving over JsNum/JsString/JsResult is also the real test that the new model is usable (R-6, R-11). Theorems that silently relied on Nat saturation or code-point order were about a different program (EV-04, EV-11); finding them is a feature.

## Read first

- the legacy proofs: `proof/Proof/<Name>.lean` for MatcherEval, MatcherRefs, FieldPathShape
- the generated modules in `lean/TsLeanCorpus/`
- `lean/TsLean/Spec.lean` (facade) and `Examples/`
- `fixtures/apps/*.ts` sources of those modules

## Deliverables

- `proof/TsLeanProofs/<Name>.lean` for MatcherEval, MatcherRefs, FieldPathShape (filling the stubs; same theorem names where the statement survives)
- `.plan/reports/P2-proof-port/T-P2-11i.md`: legacy theorem → new theorem | restated (how) | obsolete (why, witness)

## Instructions

1. Restate each theorem over the new types. Typical changes: the function result is `JsResult` (state `run = some (.ok v)` or a triple via the facade); numbers are `JsNum` (add `isSafeInt` preconditions where the legacy Nat hid them); strings are `JsString`.
2. Record obsolete theorems honestly, with the witness input and the TS vs legacy-model outputs.

## Acceptance criteria

- [x] `~/.elan/bin/lake build TsLeanProofs` exits 0
- [x] `node scripts/check-lean-axioms.mjs TsLeanProofs` exits 0
- [x] every theorem of MatcherEval, MatcherRefs, FieldPathShape is listed in the report file
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't weaken a theorem into triviality to make it pass (e.g. adding an unsatisfiable precondition). The reviewer checks that preconditions are satisfiable (give a witness).
- Use only the facade. A proof that needs raw `mvcgen` means the facade is missing a lemma: add it to `TsLean.Spec` in the same change and note it.

## Out of scope

- Effect-based proofs (P5)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-29 · omp-proof-C · claimed → review
- Did: `proof/TsLeanProofs/{MatcherEval,MatcherRefs,FieldPathShape}.lean` over the emitted corpus: 20 of 20 legacy theorems restated and proved (0 blocked, 0 obsolete); 60 new theorems (totality/outcome, closed forms, witnesses). Legacy `compareShapes_refl` and `compareShapes_symm` are false for the TS program on a NaN `reach` (and refl on `frac`): restated with premises, falsity witnessed by `compareShapes_nan_reach_refl`, `compareShapes_frac_reach_refl`, `compareShapes_nan_symm_fails`; `compareFieldPaths_symm` holds unconditionally on spec strings. Legacy prose "gte/every deny on []" is wrong (they grant); recorded. `reachLt_asymm` restated over `JsNum.lt` (helper not emitted).
- Externals: MatcherEval/MatcherRefs none. FieldPathShape reaches `ext_es_ReadonlyArray_prototype_every_6b4deab0` (callback with index) and `..._slice_06b01382` only via the named premises `ExtEvery`/`ExtSlice`, proved satisfiable (`extEvery_satisfiable`, `extSlice_satisfiable`).
- Refused: `Matcher`/`ValueRef`/matcher constructors belong to MatcherUnion (E101/E103), not claimed.
- Acceptance: `lake build TsLeanProofs` ok (63 jobs, 0 warnings in the 3 files); `node scripts/check-lean-axioms.mjs TsLeanProofs` 489 declarations clean; `pnpm check` exit 0 (4m28s, load 12-15); `node scripts/check-plan.mjs` ok.
- Evidence: `.plan/reports/P2-proof-port/T-P2-11i.md`.
- Open: none blocked. Suggestion (not filed): lowering `ReadonlyArray#every` with an index callback and `#slice` to the facade would remove `ExtEvery`/`ExtSlice`.

### 2026-09-29 · omp-reviewer · review → done (decision recorded)
- Statement-level review against the emitted `lean/TsLeanCorpus/Apps/{MatcherEval,MatcherRefs,FieldPathShape}.lean`: all theorems are over the emitted `evaluateMExpr`/`referencesTag`/`samePath`/`isStrictPrefix`/`compareShapes`/`shapeOf`/`compareFieldPaths`; `everyFrom` (reference semantics of the one opaque `every`) appears only in the named premise. Legacy counts 7+8+5 = 20 confirmed; public theorem counts 28/16/36 (new 21/8/31 = 60) match the report. No `sorry/admit/native_decide/axiom/implemented_by/set_option` in the diff.
- `ExtEvery`/`ExtSlice` examined against `TsLeanCorpus.External`: the externals are `{ε} (List JsString) (JsString → JsNum → JsResult ε Bool) → JsResult ε Bool` and `{ε} (List JsString) JsNum JsNum → JsResult ε (List JsString)`; the premises fix `ε := TslValue` and equate them to `everyFrom p 0 xs` (index passed as `.int k`, stop at first `false`, faults propagate) and to `TsLean.Array.slice`. `extEvery_satisfiable`/`extSlice_satisfiable` exhibit real functions of the exact signature (not `True`); polymorphic in ε as well. Consistent, non-vacuous.
- The false-legacy witnesses say what the report says: `compareShapes_nan_reach_refl` (`compareShapes ⟨p,NaN⟩ ⟨p,NaN⟩ = pure "BLessA"`), `compareShapes_frac_reach_refl` (`failModel .nonIntegral`), `compareShapes_nan_symm_fails` (both orders `"BLessA"` and the swap equation negated). They are proved under `hE : ExtEvery` (satisfiable).
- Independent Node re-verification: `compareShapes({a},NaN / {a},NaN)` = `BLessA`, `(NaN,1)` = `BLessA`, `(1,NaN)` = `BLessA`; `compareFieldPaths("a.**","a.b")` = `BLessA`, `("a.*","a.b")` = `Incomparable`, `("a.b","a.**")` = `ALessB`; `evaluateMExpr`: NaN bound denies, NaN value denies, `[]` with `gte` and with `every` grants, `some` over `[]` denies, `some(gte 2)` over `[1,2,5]` grants, `some(gte 3)` over `[1,2]` denies. `manifest.json` has no `refused` entry for the three modules.
- Decision: `done`. Reviewer-level fix: the hypotheses `ExtEvery`/`ExtSlice` had no follow-up; filed T-P2-30 (interpret index-callback `every`/`some` and `slice`, drop the premises), not gating T-P2-EXIT (nothing blocked); the P2 exit report must list them.
- Gates after rebase on main 21d7cad: `lake build TsLeanProofs` ok; `check-lean-axioms TsLeanProofs` 32 files, 683 declarations clean; `check-plan` valid; `pnpm check` on this branch not re-run (proof-only diff; run on the 11d, 11j and final trees).
