---
id: T-P2-11c
title: "Proof port: DecisionFold, PredicateAgreement"
phase: P2
lane: translate
status: review
owner: omp-proof-11c
claimed_at: 2026-09-29T11:18Z
size: L
priority: normal
depends_on: [T-P2-13, T-P1-10]
human_gate: null
touches:
  - "proof/TsLeanProofs/DecisionFold.lean"
  - "proof/TsLeanProofs/PredicateAgreement.lean"
  - ".plan/reports/P2-proof-port/T-P2-11c.md"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
---

# T-P2-11c — Proof port: DecisionFold, PredicateAgreement

> **Status:** `todo` · **Size:** L · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-13](T-P2-13-proofs-scaffold.md), [T-P1-10](../../P1-lean-core/tasks/T-P1-10-fixpoint-reasoning.md)
> **Unblocks:** [T-P2-EXIT](T-P2-EXIT-p2-exit.md)

## Goal

Each legacy theorem in **DecisionFold, PredicateAgreement** (30 theorems) has a counterpart in `proof/TsLeanProofs/<Name>.lean` over the generated `TsLeanCorpus` model, proved through `TsLean.Spec`, **or** is documented as obsolete in `.plan/reports/P2-proof-port/T-P2-11c.md` with the reason and (for Nat artefacts) the divergence witness.

## Why

The pilot's evidence must survive the model change. Re-proving over JsNum/JsString/JsResult is also the real test that the new model is usable (R-6, R-11). Theorems that silently relied on Nat saturation or code-point order were about a different program (EV-04, EV-11); finding them is a feature.

## Read first

- the legacy proofs: `proof/Proof/<Name>.lean` for DecisionFold, PredicateAgreement
- the generated modules in `lean/TsLeanCorpus/`
- `lean/TsLean/Spec.lean` (facade) and `Examples/`
- `fixtures/apps/*.ts` sources of those modules

## Deliverables

- `proof/TsLeanProofs/<Name>.lean` for DecisionFold, PredicateAgreement (filling the stubs; same theorem names where the statement survives)
- `.plan/reports/P2-proof-port/T-P2-11c.md`: legacy theorem → new theorem | restated (how) | obsolete (why, witness)

## Instructions

1. Restate each theorem over the new types. Typical changes: the function result is `JsResult` (state `run = some (.ok v)` or a triple via the facade); numbers are `JsNum` (add `isSafeInt` preconditions where the legacy Nat hid them); strings are `JsString`.
2. Record obsolete theorems honestly, with the witness input and the TS vs legacy-model outputs.

## Acceptance criteria

- [x] `~/.elan/bin/lake build TsLeanProofs` exits 0
- [x] `node scripts/check-lean-axioms.mjs TsLeanProofs` exits 0
- [x] every theorem of DecisionFold, PredicateAgreement is listed in the report file
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't weaken a theorem into triviality to make it pass (e.g. adding an unsatisfiable precondition). The reviewer checks that preconditions are satisfiable (give a witness).
- Use only the facade. A proof that needs raw `mvcgen` means the facade is missing a lemma: add it to `TsLean.Spec` in the same change and note it.

## Out of scope

- Effect-based proofs (P5)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-29T13:45Z · omp-proof-11c · claimed → review
- Did: `proof/TsLeanProofs/DecisionFold.lean` (evalNode, `partial_fixpoint`, structural induction over `Record_PNode` from `evalNode.eq_1`) and `proof/TsLeanProofs/PredicateAgreement.lean`; report `.plan/reports/P2-proof-port/T-P2-11c.md` (30 of 30 legacy theorems restated and proved, 0 blocked; divergences D1-D4, E1-E2 with witness theorems; no external hypotheses; no shared file touched, `proof/TsLeanProofs.lean` already imports both).
- Acceptance: `~/.elan/bin/lake build TsLeanProofs` → exit 0; `node scripts/check-lean-axioms.mjs TsLeanProofs` → exit 0 (32 files, 330 declarations, clean); every theorem listed in the report; `pnpm check` → exit 0 (5m25s, load ~40); `node scripts/check-plan.mjs` → 178 tasks valid.
- Open: none. `bind_eq_pure_iff`/`pure_inj` are duplicated in proof files and belong in `TsLean.Spec` (noted in the report).
