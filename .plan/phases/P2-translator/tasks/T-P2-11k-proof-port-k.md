---
id: T-P2-11k
title: "Proof port: GroupByHead, IterativeRoleNames"
phase: P2
lane: translate
status: done
owner: omp-proof-D
claimed_at: 2026-09-29T15:42Z
size: L
priority: normal
depends_on: [T-P2-13, T-P1-10]
human_gate: null
touches:
  - "proof/TsLeanProofs/GroupByHead.lean"
  - "proof/TsLeanProofs/IterativeRoleNames.lean"
  - ".plan/reports/P2-proof-port/T-P2-11k.md"
  - ".plan/phases/P2-translator/tasks/T-P2-24-proof-port-iterative-role-names.md"
  - ".plan/phases/P2-translator/tasks/T-P2-31-local-builder-rebinding.md"
  - ".plan/phases/P2-translator/tasks/T-P2-EXIT-p2-exit.md"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
---

# T-P2-11k — Proof port: GroupByHead, IterativeRoleNames

> **Status:** `todo` · **Size:** L · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-13](T-P2-13-proofs-scaffold.md), [T-P1-10](../../P1-lean-core/tasks/T-P1-10-fixpoint-reasoning.md)
> **Unblocks:** [T-P2-EXIT](T-P2-EXIT-p2-exit.md)

## Goal

Each legacy theorem in **GroupByHead, IterativeRoleNames** (25 theorems) has a counterpart in `proof/TsLeanProofs/<Name>.lean` over the generated `TsLeanCorpus` model, proved through `TsLean.Spec`, **or** is documented as obsolete in `.plan/reports/P2-proof-port/T-P2-11k.md` with the reason and (for Nat artefacts) the divergence witness.

> **Goal amendment (reviewer, omp-reviewer, 2026-09-29), same precedent as T-P2-11e/11g/11h:** the implementer's proofs were over the pre-T-P0-47 emission of `groupByHead`, which dropped `Map#set`/`Array#push` and could only return the empty map (a silent-wrong-meaning defect this task found and proved). T-P0-47 (CCR-EL-151) then refused the declaration (TSL-E313), so those 16 theorems were about a declaration that no longer exists and were **retired at merge**; `iterative-role-names` is refused E118/E122 (T-P0-31). Blocked is not obsolete, so the original goal is **not** met here. What THIS task delivers: the divergence analysis and Node witness (kept as historical evidence, marked superseded), the 25-theorem table, honest BLOCKED stubs (docstring + import, no theorem, no `sorry`), and the follow-ups. The obligation is carried by [T-P2-31](T-P2-31-local-builder-rebinding.md) (GroupByHead, 9 theorems; supersedes the follow-up this branch filed as T-P2-23, an id already taken on `main` by the JSON re-run, dropped at merge) and [T-P2-24](T-P2-24-proof-port-iterative-role-names.md) (IterativeRoleNames, 15 theorems; 1 already ported as `TsLeanProofs.SecurityLabel.mem_dedupStrings`); both gate T-P2-EXIT.

## Why

The pilot's evidence must survive the model change. Re-proving over JsNum/JsString/JsResult is also the real test that the new model is usable (R-6, R-11). Theorems that silently relied on Nat saturation or code-point order were about a different program (EV-04, EV-11); finding them is a feature.

## Read first

- the legacy proofs: `proof/Proof/<Name>.lean` for GroupByHead, IterativeRoleNames
- the generated modules in `lean/TsLeanCorpus/`
- `lean/TsLean/Spec.lean` (facade) and `Examples/`
- `fixtures/apps/*.ts` sources of those modules

## Deliverables

- `proof/TsLeanProofs/<Name>.lean` for GroupByHead, IterativeRoleNames (filling the stubs; same theorem names where the statement survives)
- `.plan/reports/P2-proof-port/T-P2-11k.md`: legacy theorem → new theorem | restated (how) | obsolete (why, witness)

## Instructions

1. Restate each theorem over the new types. Typical changes: the function result is `JsResult` (state `run = some (.ok v)` or a triple via the facade); numbers are `JsNum` (add `isSafeInt` preconditions where the legacy Nat hid them); strings are `JsString`.
2. Where a legacy function was a *resynthesized* loop (IterativeJsonDepthGuard, IterativeRoleNames), the new model is the **actual loop** (`for`/`partial_fixpoint`). Prove it with the T-P1-10 pattern (termination + invariant).
3. Record obsolete theorems honestly, with the witness input and the TS vs legacy-model outputs.

## Acceptance criteria

Amended by the reviewer (see the Goal amendment); the original counterpart criterion moved to T-P2-31 (GroupByHead) and T-P2-24 (IterativeRoleNames).

- [x] `~/.elan/bin/lake build TsLeanProofs` exits 0
- [x] `node scripts/check-lean-axioms.mjs TsLeanProofs` exits 0
- [x] every theorem of GroupByHead, IterativeRoleNames is listed in the report file, each with status and reason (24 BLOCKED, 1 ported elsewhere), and the retired pre-T-P0-47 theorems are listed as historical evidence
- [x] the blocking evidence is reproduced against `main` (manifest `refused`: `group-by-head#groupByHead` TSL-E313; `iterative-role-names` E118 x3, E122) and the follow-ups exist (T-P2-31, T-P2-24) and T-P2-EXIT depends on both
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't weaken a theorem into triviality to make it pass (e.g. adding an unsatisfiable precondition). The reviewer checks that preconditions are satisfiable (give a witness).
- Use only the facade. A proof that needs raw `mvcgen` means the facade is missing a lemma: add it to `TsLean.Spec` in the same change and note it.

## Out of scope

- Effect-based proofs (P5)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-29T18:00Z · omp-proof-D · claimed → review
- Did: `proof/TsLeanProofs/GroupByHead.lean` (proofs over the emitted `groupByHead`: `groupByHead_nil`, `groupByHead_cons_nil`, `groupByHead_ok_empty`, `groupByHead_only_empty_tails`, `groupByHead_eq_empty`, `groupByHead_first_slice_fault`, `groupByHead_witness_diverges`, `legacy_groupByHead_mem_false`, satisfiability of the three named external hypotheses); `proof/TsLeanProofs/IterativeRoleNames.lean` (docstring + import: `Role` E122 and `flattenPermissions`/`flattenAll`/`roleNames` E118 refused, nothing to prove); report `.plan/reports/P2-proof-port/T-P2-11k.md` with the 25-theorem table. Finding: the emitted `groupByHead` drops `Map#set`/`Array#push` receiver mutation and can only return the empty map, so the legacy grouping theorems are false of the emitted Lean (proved).
- Acceptance: `~/.elan/bin/lake build TsLeanProofs` exit 0 (62 jobs); `node scripts/check-lean-axioms.mjs TsLeanProofs` clean (32 files, 389 declarations); `#print axioms` of the new theorems only propext/Classical.choice/Quot.sound; `pnpm check` exit 0 (load average 13-16 from unrelated processes, 5m11s); `node scripts/check-plan.mjs` 194 tasks valid; every theorem of both modules is listed in the report.
- Evidence: `.plan/reports/P2-proof-port/T-P2-11k.md`.
- Deviations: `touches` gained the two follow-up task files. Only one hypothesis family per reachable external (`SliceSpec`, `MapGetSpec`, `MapSetSpec`); `Array#push` needs none (unreachable branch).
- Open: T-P2-31 (filed here as T-P2-23, renumbered at merge: that id is main's JSON re-run; fix or refuse the dropped receiver mutation, then re-port the grouping theorems), T-P2-24 (IterativeRoleNames port after T-P0-31). TRACKER not edited on the branch (rows for both new tasks to be added by the merger with `check-plan --write`).
- Next: reviewer merges; TRACKER regeneration adds T-P2-24 (the T-P2-23 file was superseded by T-P2-31 and dropped at merge).

### 2026-09-29T19:30Z · omp-reviewer · review → done
- Rebased onto `main` after T-P0-47 (CCR-EL-151). `fixtures/golden/tsir/manifest.json` now refuses `v:apps/group-by-head.ts#groupByHead` with TSL-E313, so the emitted module has no definition and the branch's 16 theorems (and 5 defs, and the `SliceSpec`/`MapGetSpec`/`MapSetSpec` hypotheses on removed externals) were about a declaration that no longer exists: RETIRED. `proof/TsLeanProofs/GroupByHead.lean` is a docstring + import stub stating BLOCKED by E313, pointing to T-P2-31; no theorem, no `sorry`. The report keeps the analysis (silent empty-map defect, Node witness re-run: `[["a",[["x"],["z"]]],["b",[["y"]]]]`, legacy grouping theorems false of the old emission) under "Historical evidence (superseded: fixed by refusal in T-P0-47)", with the retired list.
- Id collision: the branch's `T-P2-23-local-builder-mutation-dropped.md` collided with main's T-P2-23 (JSON re-run). Dropped from the branch (superseded by T-P2-31); every reference in this task file and the report repointed to T-P2-31. T-P2-31 amended: depends on T-P2-11k, re-ports all 9 legacy theorems (not 6) with a report `.plan/reports/P2-proof-port/T-P2-31.md`. T-P2-24 (id free on main) kept; added to `T-P2-EXIT.depends_on`.
- Verified: `iterative-role-names` E118 x3 + E122 unchanged on main; `grep -c ^theorem` GroupByHead 0, IterativeRoleNames 0; `~/.elan/bin/lake build TsLeanProofs` -> Build completed successfully (76 jobs); `node scripts/check-lean-axioms.mjs TsLeanProofs` -> 32 source files, 811 declarations, clean; environment audit (`Lean.collectAxioms` over every `TsLeanProofs.*` constant, canary with `sorry` detected) -> 673 declarations, 581 theorems, 0 outside {propext, Classical.choice, Quot.sound}; diff has no `sorry`/`admit`/`native_decide`/`axiom`; `node scripts/check-plan.mjs` -> valid. `pnpm check` is run once on the main-equivalent tree after T-P2-11m (both branches are proof/plan-only).
- Decision: `done` on the reviewer conditions (T-P2-11e precedent): Goal and acceptance amended to what was delivered; obligation carried by T-P2-31 and T-P2-24, both in `T-P2-EXIT.depends_on`.
