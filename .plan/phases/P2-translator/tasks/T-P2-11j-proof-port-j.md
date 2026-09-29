---
id: T-P2-11j
title: "Proof port: PredicateTree"
phase: P2
lane: translate
status: done
owner: omp-proof-C
claimed_at: 2026-09-29T16:08Z
size: M
priority: normal
depends_on: [T-P2-13, T-P1-10]
human_gate: null
touches:
  - "proof/TsLeanProofs/PredicateTree.lean"
  - ".plan/reports/P2-proof-port/T-P2-11j.md"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
---

# T-P2-11j — Proof port: PredicateTree

> **Status:** `done` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-13](T-P2-13-proofs-scaffold.md), [T-P1-10](../../P1-lean-core/tasks/T-P1-10-fixpoint-reasoning.md)
> **Unblocks:** [T-P2-EXIT](T-P2-EXIT-p2-exit.md)

## Goal

Each legacy theorem in **PredicateTree** (17 theorems) has a counterpart in `proof/TsLeanProofs/<Name>.lean` over the generated `TsLeanCorpus` model, proved through `TsLean.Spec`, **or** is documented as obsolete in `.plan/reports/P2-proof-port/T-P2-11j.md` with the reason and (for Nat artefacts) the divergence witness.

## Why

The pilot's evidence must survive the model change. Re-proving over JsNum/JsString/JsResult is also the real test that the new model is usable (R-6, R-11). Theorems that silently relied on Nat saturation or code-point order were about a different program (EV-04, EV-11); finding them is a feature.

## Read first

- the legacy proofs: `proof/Proof/<Name>.lean` for PredicateTree
- the generated modules in `lean/TsLeanCorpus/`
- `lean/TsLean/Spec.lean` (facade) and `Examples/`
- `fixtures/apps/*.ts` sources of those modules

## Deliverables

- `proof/TsLeanProofs/<Name>.lean` for PredicateTree (filling the stubs; same theorem names where the statement survives)
- `.plan/reports/P2-proof-port/T-P2-11j.md`: legacy theorem → new theorem | restated (how) | obsolete (why, witness)

## Instructions

1. Restate each theorem over the new types. Typical changes: the function result is `JsResult` (state `run = some (.ok v)` or a triple via the facade); numbers are `JsNum` (add `isSafeInt` preconditions where the legacy Nat hid them); strings are `JsString`.
2. Record obsolete theorems honestly, with the witness input and the TS vs legacy-model outputs.

## Acceptance criteria

- [x] `~/.elan/bin/lake build TsLeanProofs` exits 0
- [x] `node scripts/check-lean-axioms.mjs TsLeanProofs` exits 0
- [x] every theorem of PredicateTree is listed in the report file
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't weaken a theorem into triviality to make it pass (e.g. adding an unsatisfiable precondition). The reviewer checks that preconditions are satisfiable (give a witness).
- Use only the facade. A proof that needs raw `mvcgen` means the facade is missing a lemma: add it to `TsLean.Spec` in the same change and note it.

## Out of scope

- Effect-based proofs (P5)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-29 · omp-proof-C · claimed → review
- Did: `proof/TsLeanProofs/PredicateTree.lean` over the emitted `evalTree`/`evalTreeDirect`/`explainTree` (`partial_fixpoint`): 17 of 17 legacy theorems restated and proved (0 blocked, 0 obsolete); 59 new theorems. Legacy `eval_or_general`, `eval_negate_general`, `evalDirect_or_general`, `evalDirect_negate_general` are false for the TS program without a no-fault premise (eager `.map` faults on a later child, short-circuit faults on an earlier one): restated with a satisfiable premise, exact premise-free forms proved (`eval_or_true_iff`, `eval_negate_true_iff`, `evalDirect_or_true_iff`, `evalDirect_negate_true_iff`), falsity witnessed (`eval_or_eager_fault_witness`, `evalDirect_or_fault_witness`, `evalDirect_or_short_circuit_witness`). New: `evalTree_outcome`/`evalTreeDirect_outcome` (totality on finite trees, only fault `nonIntegral`), `evalTree_imp_direct` (eager success implies the same direct result), NaN behaviour (`Neq` grants).
- Externals: none (interpreted `mapM/everyM/someM/flat`); no hypothesis about an external anywhere. Refused: none for this module.
- Acceptance: `lake build TsLeanProofs` ok (0 warnings in the file); `node scripts/check-lean-axioms.mjs TsLeanProofs` 465 declarations clean; `pnpm check` exit 0 (6m14s, load 20-28); `node scripts/check-plan.mjs` ok.
- Evidence: `.plan/reports/P2-proof-port/T-P2-11j.md`.
- Open: none.

### 2026-09-29 · omp-reviewer · review → done (decision recorded)
- Statement-level review against the emitted `lean/TsLeanCorpus/Apps/PredicateTree.lean`: every theorem is over the emitted `evalTree`/`evalTreeDirect`/`explainTree` (`partial_fixpoint`, reasoned only through the unfolding equations and `pnode_ind`); `faulty`/`tt`/`node` are test data, not a re-derived evaluator. Legacy 17 confirmed; file has 76 theorems = 17 + 59 as reported; no external, no `sorry/admit/native_decide/axiom/implemented_by/set_option` in the diff. Restated claims checked: the four premise-carrying legacy statements have a satisfiable premise (`or_premise_witness` builds a concrete `or [true,false]`), an exact premise-free iff (`eval_or_true_iff`, `eval_negate_true_iff`, `evalDirect_or_true_iff`, `evalDirect_negate_true_iff`), and a proved falsity witness for the unrestated form (`eval_or_eager_fault_witness`, `evalDirect_or_fault_witness`, both include the negated iff; `evalDirect_or_short_circuit_witness` shows the asymmetry). `evalTree_imp_direct` says what the report says (eager `pure b` implies direct `pure b`).
- Finding (low): the P1-P3 witnesses fault only through the model's erased-`frac` refusal; real JS does not fault (`evalTree(or[true, Eq 1.5], 1.5)` is `true`). The report described the divergences as facts about the TS program; a reviewer note now scopes them to the model's fault channel (report, divergences). Theorems unaffected.
- Independent Node re-verification (fixtures/apps/predicate-tree.ts): NaN field: `Neq` grants, `Eq` and `Gte` deny; unknown `op` falls to `field < bound` (`Zzz`,5 on 3 true, on 7 false); unknown tag denies; `negate []` true, `negate [false,true]` false, `negate [false,false]` true; `or []` false, `and []` true; `explainTree(and[Eq,Gte])` = `[and,Eq,Gte]`; `and[or[Eq 1,Gte 5],true]` grants at 5 and denies at 0 (both evaluators).
- Decision: `done`.
- Gates after rebase on main d3056f4 (load average 15-45, unrelated processes): `lake build TsLeanProofs` ok; `check-lean-axioms TsLeanProofs` 32 files, 781 declarations clean; `pnpm check` run on this branch, result in the merge commit note of the final report.
