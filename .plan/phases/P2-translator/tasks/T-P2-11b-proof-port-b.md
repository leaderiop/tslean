---
id: T-P2-11b
title: "Proof port: SecurityLabel, CombiningAlgorithms, EvaluatorKernels"
phase: P2
lane: translate
status: done
owner: omp-proof-11b
claimed_at: 2026-09-29T00:17Z
size: M
priority: normal
depends_on: [T-P2-13, T-P1-10]
human_gate: null
touches:
  - "proof/TsLeanProofs/SecurityLabel.lean"
  - "proof/TsLeanProofs/CombiningAlgorithms.lean"
  - "proof/TsLeanProofs/EvaluatorKernels.lean"
  - ".plan/reports/P2-proof-port/T-P2-11b.md"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
---

# T-P2-11b — Proof port: SecurityLabel, CombiningAlgorithms, EvaluatorKernels

> **Status:** `done` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-13](T-P2-13-proofs-scaffold.md), [T-P1-10](../../P1-lean-core/tasks/T-P1-10-fixpoint-reasoning.md)
> **Unblocks:** [T-P2-EXIT](T-P2-EXIT-p2-exit.md)

## Goal

Each legacy theorem in **SecurityLabel, CombiningAlgorithms, EvaluatorKernels** (18 theorems) has a counterpart in `proof/TsLeanProofs/<Name>.lean` over the generated `TsLeanCorpus` model, proved through `TsLean.Spec`, **or** is documented as obsolete in `.plan/reports/P2-proof-port/T-P2-11b.md` with the reason and (for Nat artefacts) the divergence witness.

## Why

The pilot's evidence must survive the model change. Re-proving over JsNum/JsString/JsResult is also the real test that the new model is usable (R-6, R-11). Theorems that silently relied on Nat saturation or code-point order were about a different program (EV-04, EV-11); finding them is a feature.

## Read first

- the legacy proofs: `proof/Proof/<Name>.lean` for SecurityLabel, CombiningAlgorithms, EvaluatorKernels
- the generated modules in `lean/TsLeanCorpus/`
- `lean/TsLean/Spec.lean` (facade) and `Examples/`
- `fixtures/apps/*.ts` sources of those modules

## Deliverables

- `proof/TsLeanProofs/<Name>.lean` for SecurityLabel, CombiningAlgorithms, EvaluatorKernels (filling the stubs; same theorem names where the statement survives)
- `.plan/reports/P2-proof-port/T-P2-11b.md`: legacy theorem → new theorem | restated (how) | obsolete (why, witness)

## Instructions

1. Restate each theorem over the new types. Typical changes: the function result is `JsResult` (state `run = some (.ok v)` or a triple via the facade); numbers are `JsNum` (add `isSafeInt` preconditions where the legacy Nat hid them); strings are `JsString`.
2. Record obsolete theorems honestly, with the witness input and the TS vs legacy-model outputs.

## Acceptance criteria

- [ ] `~/.elan/bin/lake build TsLeanProofs` exits 0
- [ ] `node scripts/check-lean-axioms.mjs TsLeanProofs` exits 0
- [ ] every theorem of SecurityLabel, CombiningAlgorithms, EvaluatorKernels is listed in the report file
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't weaken a theorem into triviality to make it pass (e.g. adding an unsatisfiable precondition). The reviewer checks that preconditions are satisfiable (give a witness).
- Use only the facade. A proof that needs raw `mvcgen` means the facade is missing a lemma: add it to `TsLean.Spec` in the same change and note it.

## Out of scope

- Effect-based proofs (P5)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-29T03:00Z · omp-proof-11b · in-progress → review
- Did: proofs over the emitted `covers`/`compareLabels`/`labelDominates`, all four CombiningAlgorithms functions, and the EvaluatorKernels kernels + `ERROR_CODES`; opaque externals used only through named hypotheses (`EverySpec`, `SetHasSpec`, `FindSpec`, `MapSpec`, `FindBoolSpec`). Blocked: `join_dominates_left/right`, `mem_dedupStrings` (join/meet refused TSL-E213: `Math` identifier unresolved). Follow-up task T-P2-18 (added; `touches` deviation: its task file). Divergence: `labelDominates_refl` needs an integral level (NaN witness `labelDominates_nan_level`). Legacy count is 17, not 18.
- Acceptance: `lake build TsLeanProofs` -> exit 0; `node scripts/check-lean-axioms.mjs TsLeanProofs` -> 32 files, 102 declarations, clean; `pnpm check` -> exit 0; `check-plan` -> 167 tasks valid.
- Evidence: `.plan/reports/P2-proof-port/T-P2-11b.md`.
- Open: T-P2-18 for join/meet. Reviewer: regenerate TRACKER for the new T-P2-18 row.

### 2026-09-29T05:10Z · omp-reviewer · review → done
- Reviewed: diff limited to the three proof files, the report, this task file, and the new follow-up T-P2-18 (plan file; touches deviation accepted). Every theorem is over the emitted `TsLeanCorpus.Apps.{SecurityLabel,CombiningAlgorithms,EvaluatorKernels}` definitions; no re-derived model. Legacy names present in the new files except the three blocked (`join_dominates_left/right`, `mem_dedupStrings`), which the report lists as BLOCKED with the TSL-E213 cause (front-end `Math.max/min` callee).
- Correction (reviewer edit to the report): legacy count is 18 (6+6+6), so 15 restated + 3 blocked, not 17/14 as the implementer's report and handoff said.
- Five hypotheses (`EverySpec`, `SetHasSpec`, `FindSpec`, `MapSpec`, `FindBoolSpec`): named, `def ... : Prop`, listed in the report table with the external each refers to. Satisfiability checked in a scratch file: for each, a function with the external's exact signature equal to the reference semantics exists; the local `findM` also provably equals `TsLean.Array.findM`. Proof-local reference functions (`everyM`, `findM`, `mapM'`) are duplicated across modules rather than taken from the `TsLean.Array` library; not a defect, but consolidation is worth doing when the externals are interpreted (T-P5).
- Follow-up T-P2-18 verified: id free (no collision on any branch), lane front, `depends_on: [T-P2-11b]`, touches cover the front-end/callee lowering, goldens, corpus and the proof file; status todo. Added to T-P2-EXIT `depends_on` so the blocked join/meet theorems cannot be silently dropped from the P2 exit. TRACKER regenerated (T-P2-18 row present).
- Re-ran: `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests` exit 0; `check-lean-axioms` TsLean/TsLeanCorpus/TsLeanProofs clean (1061/1036/186 declarations); `#print axioms` on labelDominates_nan_level, covers_of_subset, deny_overrides_stops_at_first_deny, error_codes_injective → propext/Classical.choice/Quot.sound only; generators `--check` twice exit 0; spec gates and check-plan exit 0; `pnpm check` exit 0.
