---
id: T-P2-27
title: "Proof port follow-up: PermissionProvenance (visit, permissionProvenance) once H-11 is resolved"
phase: P2
lane: translate
status: in-progress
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

- [ ] `~/.elan/bin/lake build TsLeanProofs`, `node scripts/check-lean-axioms.mjs TsLeanProofs`, `pnpm check` exit 0
- [ ] every one of the 14 theorems is listed in `.plan/reports/P2-proof-port/T-P2-27.md` (proved / restated / obsolete / blocked with reason)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
