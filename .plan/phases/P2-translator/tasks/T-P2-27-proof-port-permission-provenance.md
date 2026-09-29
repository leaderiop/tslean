---
id: T-P2-27
title: "Proof port follow-up: PermissionProvenance (visit, permissionProvenance) once H-11 is resolved"
phase: P2
lane: translate
status: review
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
