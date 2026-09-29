---
id: T-P2-11e
title: "Proof port: RolePermissions, RulePolicyMutual, ChainSafety"
phase: P2
lane: translate
status: review
owner: omp-proof-11e
claimed_at: 2026-09-29T08:29Z
size: M
priority: normal
depends_on: [T-P2-13, T-P1-10]
human_gate: null
touches:
  - "proof/TsLeanProofs/RolePermissions.lean"
  - "proof/TsLeanProofs/RulePolicyMutual.lean"
  - "proof/TsLeanProofs/ChainSafety.lean"
  - ".plan/reports/P2-proof-port/T-P2-11e.md"
  - ".plan/phases/P0-front-end/tasks/T-P0-29-recursive-named-types.md"
  - ".plan/phases/P2-translator/tasks/T-P2-19-proof-port-e-rerun.md"
  - ".plan/phases/P2-translator/tasks/T-P2-EXIT-p2-exit.md"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
---

# T-P2-11e — Proof port: RolePermissions, RulePolicyMutual, ChainSafety

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-13](T-P2-13-proofs-scaffold.md), [T-P1-10](../../P1-lean-core/tasks/T-P1-10-fixpoint-reasoning.md)
> **Unblocks:** [T-P2-EXIT](T-P2-EXIT-p2-exit.md)

## Goal

Each legacy theorem in **RolePermissions, RulePolicyMutual, ChainSafety** (21 theorems) has a counterpart in `proof/TsLeanProofs/<Name>.lean` over the generated `TsLeanCorpus` model, proved through `TsLean.Spec`, **or** is documented as obsolete in `.plan/reports/P2-proof-port/T-P2-11e.md` with the reason and (for Nat artefacts) the divergence witness.

> **Reviewer amendment (omp-reviewer, 2026-09-29, PROTOCOL §10):** the counterparts turned out to be impossible on the current front end (all 11 functions are `refused`; a record with a refused field is emitted without it). Blocked is not obsolete, so the original goal is **not** met by this task; it is transferred, unchanged, to **T-P2-19** (which depends on T-P0-28 and T-P0-29), and **T-P2-EXIT now depends on T-P2-19** so the 21 theorems cannot be dropped from the phase exit. What THIS task delivers, and what `done` means here: the reproduced blocking analysis, the 21-theorem table with a per-theorem plan and divergence analysis (D1-D3), honest BLOCKED stubs (docstring only, no `sorry`), and the follow-up tasks T-P0-28, T-P0-29, T-P2-19.

## Why

The pilot's evidence must survive the model change. Re-proving over JsNum/JsString/JsResult is also the real test that the new model is usable (R-6, R-11). Theorems that silently relied on Nat saturation or code-point order were about a different program (EV-04, EV-11); finding them is a feature.

## Read first

- the legacy proofs: `proof/Proof/<Name>.lean` for RolePermissions, RulePolicyMutual, ChainSafety
- the generated modules in `lean/TsLeanCorpus/`
- `lean/TsLean/Spec.lean` (facade) and `Examples/`
- `fixtures/apps/*.ts` sources of those modules

## Deliverables

- `proof/TsLeanProofs/<Name>.lean` for RolePermissions, RulePolicyMutual, ChainSafety (filling the stubs; same theorem names where the statement survives)
- `.plan/reports/P2-proof-port/T-P2-11e.md`: legacy theorem → new theorem | restated (how) | obsolete (why, witness)

## Instructions

1. Restate each theorem over the new types. Typical changes: the function result is `JsResult` (state `run = some (.ok v)` or a triple via the facade); numbers are `JsNum` (add `isSafeInt` preconditions where the legacy Nat hid them); strings are `JsString`.
2. Record obsolete theorems honestly, with the witness input and the TS vs legacy-model outputs.

## Acceptance criteria

Amended by the reviewer (see the Goal amendment); the original counterpart criterion moved to T-P2-19.

- [x] `~/.elan/bin/lake build TsLeanProofs` exits 0
- [x] `node scripts/check-lean-axioms.mjs TsLeanProofs` exits 0
- [x] every theorem of RolePermissions, RulePolicyMutual, ChainSafety is listed in the report file, each with status and reason (21/21 BLOCKED)
- [x] the blocking evidence is reproduced against `main` and the follow-up tasks exist (T-P0-28, T-P0-29, T-P2-19) and T-P2-EXIT depends on T-P2-19
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't weaken a theorem into triviality to make it pass (e.g. adding an unsatisfiable precondition). The reviewer checks that preconditions are satisfiable (give a witness).
- Use only the facade. A proof that needs raw `mvcgen` means the facade is missing a lemma: add it to `TsLean.Spec` in the same change and note it.

## Out of scope

- Effect-based proofs (P5)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-29T10:45Z · omp-proof-11e · claimed → review (BLOCKED outcome: 0 of 21 theorems portable)
- Did: reproduced why nothing can be proved: all 13 functions [sic, see reviewer entry: 11] of role-permissions, policy-trees (ChainSafety) and rule-policy-mutual are `refused` (TSL-E118 x3, TSL-E103 x8, `fixtures/golden/tsir/manifest.json`), the emitted corpus modules contain no function. Root cause 1 (front-end lowers functions before collecting type decls, `ids` empty, recursive interfaces expand to the depth bound; recursive union refuses E103). Root cause 2 (soundness bug): a record with a refused field is emitted without it and the diagnostic is dropped (`Rule`, `PolicyRule` lose `condition`). Wrote `.plan/reports/P2-proof-port/T-P2-11e.md` (21-theorem table, per-theorem plan, divergence analysis D1-D3), updated the three stub docstrings, filed T-P0-28, T-P0-29, T-P2-19. No theorem, no hypothesis, no shared file edited (proof/TsLeanProofs.lean untouched).
- Acceptance: "every theorem listed in the report" met (21/21 listed, all BLOCKED with reason); `lake build TsLeanProofs` exit 0 (55 jobs); `check-lean-axioms TsLeanProofs`: 32 files, 186 declarations, clean; `pnpm check` result recorded below. The criterion "each legacy theorem has a counterpart or is documented obsolete" is NOT satisfied for the counterpart half: they are blocked, not obsolete, with the exact obstruction and follow-ups (PROTOCOL §10, task Pitfalls). Reviewer decides whether that closes T-P2-11e or T-P2-EXIT waits on T-P2-19.
- Evidence: report above; commit on branch `tsl/T-P2-11e-proof-port-e`.
- Deviations: touches extended with the three follow-up task files (new task files, PROTOCOL §6.5). Temporary debug print in `packages/front/src/types.ts` for the E118 trace was reverted (`git status` clean for packages/front).
- Open: T-P0-28, T-P0-29, T-P2-19 (not in TRACKER on this branch; merger regenerates). T-P2-EXIT depends on T-P2-11e only; consider adding T-P2-19 to it.
- Next: a front-end agent takes T-P0-28 (S) then T-P0-29 (L), coordinating with T-P2-18 on packages/front.
- Gates (addendum, same entry): `pnpm check` on the branch, load avg 160-180: first run failed ONLY `packages/front/test/lower-module.test.ts` "produces a TsirProgram that validates against the tsir schema" (5000 ms timeout, 7.8 s under load; the test file belongs to T-M0-21's timing work); the rerun of the whole `pnpm check` exited 0 (102 files, 746 tests passed, check-plan 173 tasks valid, steps 10-79 green). `~/.elan/bin/lake build TsLeanProofs` exit 0; `node scripts/check-lean-axioms.mjs TsLeanProofs`: 32 files, 186 declarations, clean.
