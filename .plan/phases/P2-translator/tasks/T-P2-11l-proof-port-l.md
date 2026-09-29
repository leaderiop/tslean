---
id: T-P2-11l
title: "Proof port: RecordUnknownWidening, NumberGuardErasure"
phase: P2
lane: translate
status: done
owner: omp-proof-D
claimed_at: 2026-09-29T15:54Z
size: M
priority: normal
depends_on: [T-P2-13, T-P1-10]
human_gate: null
touches:
  - "proof/TsLeanProofs/RecordUnknownWidening.lean"
  - "proof/TsLeanProofs/NumberGuardErasure.lean"
  - ".plan/reports/P2-proof-port/T-P2-11l.md"
  - ".plan/phases/P2-translator/tasks/T-P2-25-record-unknown-widening-model.md"
  - ".plan/phases/P2-translator/tasks/T-P2-26-number-predicates-interpreted.md"
  - ".plan/phases/P2-translator/tasks/T-P2-EXIT-p2-exit.md"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
---

# T-P2-11l — Proof port: RecordUnknownWidening, NumberGuardErasure

> **Status:** `done` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-13](T-P2-13-proofs-scaffold.md), [T-P1-10](../../P1-lean-core/tasks/T-P1-10-fixpoint-reasoning.md)
> **Unblocks:** [T-P2-EXIT](T-P2-EXIT-p2-exit.md)

## Goal

Each legacy theorem in **RecordUnknownWidening, NumberGuardErasure** (12 theorems) has a counterpart in `proof/TsLeanProofs/<Name>.lean` over the generated `TsLeanCorpus` model, proved through `TsLean.Spec`, **or** is documented as obsolete in `.plan/reports/P2-proof-port/T-P2-11l.md` with the reason and (for Nat artefacts) the divergence witness.

> **Goal amendment (reviewer, omp-reviewer):** delivered = NumberGuardErasure 8 of 8 legacy theorems restated and proved over the emitted corpus (the "guards are erased" claim proved false over `JsNum`, with witnesses), RecordUnknownWidening 0 of 4: those are BLOCKED, not obsolete (all four declarations refused TSL-E106, the emitted module is empty). The counterpart-or-obsolete obligation for the four blocked theorems is carried unchanged by [T-P2-25](T-P2-25-record-unknown-widening-model.md), which gates T-P2-EXIT.

## Why

The pilot's evidence must survive the model change. Re-proving over JsNum/JsString/JsResult is also the real test that the new model is usable (R-6, R-11). Theorems that silently relied on Nat saturation or code-point order were about a different program (EV-04, EV-11); finding them is a feature.

## Read first

- the legacy proofs: `proof/Proof/<Name>.lean` for RecordUnknownWidening, NumberGuardErasure
- the generated modules in `lean/TsLeanCorpus/`
- `lean/TsLean/Spec.lean` (facade) and `Examples/`
- `fixtures/apps/*.ts` sources of those modules

## Deliverables

- `proof/TsLeanProofs/<Name>.lean` for RecordUnknownWidening, NumberGuardErasure (filling the stubs; same theorem names where the statement survives)
- `.plan/reports/P2-proof-port/T-P2-11l.md`: legacy theorem → new theorem | restated (how) | obsolete (why, witness)

## Instructions

1. Restate each theorem over the new types. Typical changes: the function result is `JsResult` (state `run = some (.ok v)` or a triple via the facade); numbers are `JsNum` (add `isSafeInt` preconditions where the legacy Nat hid them); strings are `JsString`.
2. Record obsolete theorems honestly, with the witness input and the TS vs legacy-model outputs.

## Acceptance criteria

Amended by the reviewer (see the Goal amendment): the counterpart-or-obsolete criterion holds for NumberGuardErasure; the four RecordUnknownWidening theorems moved to T-P2-25.

- [x] `~/.elan/bin/lake build TsLeanProofs` exits 0
- [x] `node scripts/check-lean-axioms.mjs TsLeanProofs` exits 0
- [x] every theorem of RecordUnknownWidening, NumberGuardErasure is listed in the report file (12/12: 8 restated, 4 blocked with reason)
- [x] the blocked theorems' follow-up exists (T-P2-25) and T-P2-EXIT depends on it
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't weaken a theorem into triviality to make it pass (e.g. adding an unsatisfiable precondition). The reviewer checks that preconditions are satisfiable (give a witness).
- Use only the facade. A proof that needs raw `mvcgen` means the facade is missing a lemma: add it to `TsLean.Spec` in the same change and note it.

## Out of scope

- Effect-based proofs (P5)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-29T18:05Z · omp-proof-D · claimed → review
- Did: `proof/TsLeanProofs/NumberGuardErasure.lean` (all 8 legacy theorems over the emitted `isValidPermits`/`isInvalidPermits`/`isBoundedValue`/`clampDepth`, for every `JsNum`; the guard-erasure claim is false over `JsNum` and witnessed: `isValidPermits_guard_not_erased`, `isBoundedValue_guard_not_erased`, `clampDepth_nan`, `isValidPermits_frac`, `isBoundedValue_frac_faults`); `proof/TsLeanProofs/RecordUnknownWidening.lean` (docstring + import: all four declarations refused TSL-E106, generated module empty); report `.plan/reports/P2-proof-port/T-P2-11l.md` with the 12-theorem table.
- Acceptance: `~/.elan/bin/lake build TsLeanProofs` exit 0 (62 jobs); `node scripts/check-lean-axioms.mjs TsLeanProofs` clean (32 files, 397 declarations); `#print axioms` key theorems propext/Quot.sound only; `pnpm check` exit 0 (3m53s, load average 13); `node scripts/check-plan.mjs` valid; every theorem of both modules is in the report.
- Evidence: `.plan/reports/P2-proof-port/T-P2-11l.md`.
- Deviations: `touches` gained the two follow-up task files. Hypotheses only on the three `Number.is*` externals (named, satisfiable, listed).
- Open: T-P2-25 (open records over `unknown`: model or permanent refusal, then port RecordUnknownWidening), T-P2-26 (interpret `Number.is*` through `JsNum.isInteger/isFinite/isNaN`, delete the hypotheses). TRACKER rows for both to be added by the merger.
- Next: reviewer merges.


### 2026-09-29 · omp-reviewer · review → done (decision recorded)
- Statement-level review against the emitted `lean/TsLeanCorpus/Apps/NumberGuardErasure.lean`: theorems are over the emitted `isValidPermits`/`isInvalidPermits`/`isBoundedValue`/`clampDepth`; legacy 8 + 4 = 12 confirmed, `NumberGuardErasure.lean` has 24 theorems. `IsIntegerSpec`/`IsFiniteSpec`/`IsNaNSpec` (`f n = pure (JsNum.isInteger/isFinite/isNaN n)`, fault type `TslValue`) examined against `External.lean` (`{ε} (p0 : JsNum) : JsResult ε Bool`) and `lean/TsLean/Num.lean` (`isInteger` only `.int`; `isFinite` `.int` and `.frac`; `isNaN` only `.nan`, i.e. the JS semantics on the four-way `JsNum` classification): the `*_satisfiable` theorems exhibit real functions `fun n => pure (JsNum.isX n)`, the three are independent, not contradictory. The falsity witnesses say what the report says: `isValidPermits_guard_not_erased` (`JsNum.gt .posInf (.int 0) = pure true` and `isValidPermits .posInf = pure false`), `isBoundedValue_guard_not_erased` (`Infinity >= 0` is `true`, the function `false`), `clampDepth_nan` (`= pure (.int 0)`, `≠ pure .nan`). `isBoundedValue_frac_faults` is honestly labelled a model limit (JS answers).
- Independent Node re-verification (fixtures/apps/number-guard-erasure.ts): `isValidPermits` of `Infinity,NaN,0.5,3,0,-2` = `false,false,false,true,false,false`; `isInvalidPermits` the negation; `isBoundedValue(Infinity,0)` false while `Infinity>=0` is true, `(5,3)` true, `(0.5,0)` true (the model faults: N2), `(3,NaN)` false, `(3,Infinity)` false; `clampDepth(NaN)` 0, `(5)` 5, `(0.5)` 0.5, `(Infinity)` Infinity. `manifest.json` `refused`: `t:apps/record-unknown-widening.ts#Resource`, `#Stamped`, `v:...#stamp`, `v:...#resourceIdentity`, all TSL-E106; the generated module is empty; none for number-guard-erasure. No `sorry/admit/native_decide/axiom/implemented_by/set_option` in the diff.
- Decision: `done` on the reviewer conditions: (1) Goal/acceptance amended to what was delivered (12/12 accounted: 8 proved, 4 blocked not obsolete); (2) the counterpart obligation of the 4 blocked theorems is carried by T-P2-25 (unchanged acceptance: model or permanently refuse, then port); (3) T-P2-25 added to `T-P2-EXIT.depends_on`. T-P2-26 (drop the three `Number.is*` hypotheses) does not gate the exit (no theorem blocked); the P2 exit report must list `IsIntegerSpec`/`IsFiniteSpec`/`IsNaNSpec`.
- Gates after rebase on main 1220c41: `lake build TsLeanProofs` ok; `check-lean-axioms TsLeanProofs` 32 files, 811 declarations clean; `check-plan` 198 valid; `pnpm check` on this branch not re-run (proof-only diff; run on the 11d and 11j trees and on the final tree).
