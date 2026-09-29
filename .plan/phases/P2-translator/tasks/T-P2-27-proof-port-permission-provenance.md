---
id: T-P2-27
title: "Proof port follow-up: PermissionProvenance (visit, permissionProvenance) once H-11 is resolved"
phase: P2
lane: translate
status: done
owner: omp-front-32
claimed_at: 2026-09-30T00:45:00Z
size: M
priority: normal
depends_on: [T-P2-11m, T-P0-32]
human_gate: null
touches:
  - "proof/TsLeanProofs/PermissionProvenance.lean"
  - ".plan/reports/P2-proof-port/T-P2-27.md"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
ccr: null
---

# T-P2-27 — PermissionProvenance proofs, unblocked by T-P0-32

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-11m](T-P2-11m-proof-port-m.md) (the blocked-theorem table), [T-P0-32](../../P0-front-end/tasks/T-P0-32-permission-provenance-visit.md) (owner decision H-11; only options A and B extract `visit`)

## Goal

`permission-provenance#visit` (TSL-E303: reference comparison of two `Role` objects) and `#permissionProvenance` (TSL-E217) are refused, so T-P2-11m ported none of the 14 legacy theorems of `proof/Proof/PermissionProvenance.lean` (`visit_leaf_smoke`, `visit_own_permission_smoke`, `visit_seen_guard`, `role_beq_false_of_name_ne`, `role_beq_refl_grandparent`, `hgp1`, `hpa`, `hgp2`, `hpb`, `permission_provenance_absorbs_shared_diamond`, `role_beq_refl_leaf`, `hleaf1`, `hleaf2`, `permission_provenance_dedups_repeated_parent`). When T-P0-32 lands option A (primitive key) or B (explicit structural-identity assumption), state and prove them over the EMITTED `visit` / `permissionProvenance` in `proof/TsLeanProofs/PermissionProvenance.lean`; if option C (keep refused) is chosen, close this task `dropped` with the reason.

## Facts to build on

- Option A changes the program (compares `r.name`): legacy theorems about distinct same-named roles (`role_beq_false_of_name_ne`) change meaning; record each as restated or obsolete with the differing input. Option B: every theorem states the "no two distinct roles are structurally equal" assumption explicitly.
- `visit` is a `partial_fixpoint` (a reduce over `inherits`, `monotone_reduceM`): unfolding equations and fixpoint induction only; restate with termination premises (finite acyclic role graph, a satisfiable premise with a witness) where a total result is needed.
- Do not prove a structural-`BEq` version of a reference comparison without stating it as the assumption.

## Acceptance criteria

- [x] `~/.elan/bin/lake build TsLeanProofs`, `node scripts/check-lean-axioms.mjs TsLeanProofs`, `pnpm check` exit 0
- [x] every one of the 14 theorems is listed in `.plan/reports/P2-proof-port/T-P2-27.md` (proved / restated / obsolete / blocked with reason)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29T22:25Z · omp-front-32 · in-progress → review
- Stacked on `tsl/T-P0-32-permission-provenance-visit` (T-P0-32 in review, unmerged; the orchestrator asked for stacking, so `depends_on` T-P0-32 is not yet `done`). Merge T-P0-32 first, then rebase this branch (only 3 files of its own: the proof module, the report, this task file).
- Did: `proof/TsLeanProofs/PermissionProvenance.lean`, 26 theorems over the EMITTED `visit`/`permissionProvenance` (read first: `visit.eq_1`, `partial_fixpoint`). Legacy 14: proved 10 (`visit_leaf_smoke`, `visit_own_permission_smoke`, `hgp1`, `hpa`, `hgp2`, `hpb`, `permission_provenance_absorbs_shared_diamond`, `hleaf1`, `hleaf2`, `permission_provenance_dedups_repeated_parent`), restated 4 (`visit_seen_guard` on the name guard; `role_beq_false_of_name_ne` → `nameSeen_false_iff`; `role_beq_refl_grandparent`/`role_beq_refl_leaf` → `nameSeen_of_mem`/`visit_of_mem`), obsolete 0, blocked 0. New: `someM_pure`, `mapM_pure`, `visit_step`, `inherits_lt`, `reduceM_inv`, `visit_total_inv`, `visit_total`, `visit_names_nodup`, `permissionProvenance_eq`, `permissionProvenance_total`, `doc_read`, `permission_provenance_twins_drops_second` (the H-11 deviation in the model). Report `.plan/reports/P2-proof-port/T-P2-27.md` (table, assumptions, Node-vs-Lean, divergences).
- Honesty: no hypothesis, no external (module declares none), no JsNum; recursion only through `visit.eq_1`; totality by strong induction on `sizeOf` (finite Lean values; cyclic TS graphs unrepresentable, Node terminates on them by the name guard: `a.inherits=[a]` → `[{doc:read,a,[a]}]`); theorems are about the fixture AS CHANGED by H-11 option A, not about qadi's reference comparison (stated in the module docstring and the report).
- Acceptance: `~/.elan/bin/lake build TsLeanProofs` → ok (81 jobs); `node scripts/check-lean-axioms.mjs TsLeanProofs` → 33 files, 900 declarations, clean; `#print axioms` of all 26 ⊆ {propext, Classical.choice, Quot.sound} (21 with Classical.choice via `partial_fixpoint`/simp, 5 without); `pnpm check` → exit 0 (3m45s, 3740 + 6 tests); `pnpm tsc -p packages/tsconfig.json` → 0; `gen-tsir-goldens --check` / `gen-corpus-lean --check` ×2 → byte-identical; `node scripts/check-plan.mjs` → 0 (warnings: pre-existing overlaps only).
- Open: none.

### 2026-09-30T02:00Z · omp-reviewer · review → done
- Rebased with `git rebase --onto main 798ba46` (the old T-P0-32 tip; T-P0-32 merged as 145db1d). Conflict only in this file's front matter (main's claim commit vs the branch's `in-progress`): kept `claimed_at` of the claim on `main`. After the rebase the emitted module is unchanged (`gen-corpus-lean --check` → 129 byte-identical; T-P0-54's capture fix touches TSIR metadata only), so every theorem is still about the emitted `TsLeanCorpus.Apps.PermissionProvenance.visit`/`permissionProvenance` (the proofs go through `visit.eq_1` and the emitted `permissionProvenance` definition; the helper defs `nameSeen`/`ownGrants`/`step` appear only in statements proved equal to the emitted unfolding).
- Statement review: 26 theorems (`grep -c '^theorem'`), legacy 14 → 10 proved with the same claim in `JsResult` (`= pure …` for every `ε`), 4 restated (the three `roleEq`/`BEq Role` lemmas have no subject after H-11 option A; `visit_seen_guard` on the name guard) — matches the report table; `visit_total` (strong induction on `sizeOf`, finite Lean trees), `visit_names_nodup` (from `[]`), `permission_provenance_twins_drops_second` states the H-11 deviation. `#print axioms` of all 26 (reviewer scratch file importing `TsLeanProofs.PermissionProvenance`): 21 × {propext, Classical.choice, Quot.sound}, 5 × {propext, Quot.sound}; no `sorry`/`admit`/`native_decide`/`axiom` in the file; `check-lean-axioms TsLeanProofs` → 900 declarations, clean.
- Fresh Node runs of the fixture (`node --experimental-strip-types`, reviewer scratch): diamond `child→{pa,pb}→grand` → `[{doc:read, grand, [child,pa,grand]}]` = `permission_provenance_absorbs_shared_diamond`; twins `child→[grand(doc:read), grand'(doc:write)]` → `[{doc:read, grand, [child,grand]}]` only = `permission_provenance_twins_drops_second`; cyclic `a.inherits = [a]` → terminates, `[{doc:read, a, [a]}]` (the name guard; not representable in Lean, as the module docstring says); repeated parent `dup→[leaf,leaf]` → `[{doc:read, leaf, [dup,leaf]}]` = `permission_provenance_dedups_repeated_parent`.
- Gates: `pnpm check` → exit 0 (318 s, load 5–6; vitest 138 files / 3862 tests); `pnpm tsc -p packages/tsconfig.json` → 0; generators `--check` ×2 → 48 / 129 identical; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests tsl-oracle` → 0 (233 jobs); `check-lean-axioms` TsLean 1397 / TsLeanCorpus 2398 / Oracle 495 / TsLeanProofs 900 → clean; spec gates → 0; `check-plan` → 0; per-module `lake build TsLeanCorpus.Apps.<M>` → 47/47.
- Note: the report's first line still says "stacked on … T-P0-32 in review, not merged" — historical at writing time; T-P0-32 is merged (145db1d).

