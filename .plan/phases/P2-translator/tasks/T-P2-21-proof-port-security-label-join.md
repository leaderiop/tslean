---
id: T-P2-21
title: "Proof port: SecurityLabel join theorems over the emitted join (join_dominates_left/right, mem_dedupStrings)"
phase: P2
lane: translate
status: done
owner: omp-proof-21
claimed_at: 2026-09-29T09:52Z
size: M
priority: normal
depends_on: [T-P2-18, T-P2-11b]
human_gate: null
touches:
  - "proof/TsLeanProofs/SecurityLabel.lean"
  - ".plan/reports/P2-proof-port/T-P2-21.md"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
ccr: null
---

# T-P2-21 — SecurityLabel proofs unblocked by `join` / `meet`

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-18](T-P2-18-math-namespace-callees.md) (`join`/`meet` now emitted), [T-P2-11b](T-P2-11b-proof-port-b.md) (the module's existing proofs and assumptions)
> **Unblocks:** [T-P2-EXIT](T-P2-EXIT-p2-exit.md) (INV-PILOT-004, ADR-QD-029 under-classification)

## Goal

T-P2-11b could not port `join_dominates_left`, `join_dominates_right` and `mem_dedupStrings` because `join`/`meet` were refused (TSL-E213). T-P2-18 emits both in `lean/TsLeanCorpus/Apps/SecurityLabel.lean`. State and prove these over the EMITTED definitions in `proof/TsLeanProofs/SecurityLabel.lean` and record each in the report (proved / restated / blocked with reason).

## Facts to build on (from T-P2-18, measured)

- `join a b` is `do let m ← TsLean.Math.max [a.level, b.level]; return { level := m, compartments := filterMap (str keys) (JsSet.values (JsSet.ofValues (map .str (a.compartments ++ b.compartments)))) }`: no external.
- `meet` additionally calls the opaque external `ext_es_ReadonlyArray_prototype_filter_52a44e9a` and `ext_es_Set_prototype_has_c5f85306`.
- `mem_dedupStrings` becomes a membership fact about `JsSet.values (JsSet.ofValues ..)`; `has_ofValues_str` (already proved by T-P2-11b) is the base lemma.
- `TsLean.Math.max` takes the argument list (`JsNum.max`): NaN and a fractional level are not integers (`labelDominates_nan_level`).

## Instructions

1. `join_dominates_left/right`: precondition = both levels integral (`JsNum.int`); mark it ASSUMED in the report with a witness label, and never drop it. Reuse `covers_of_subset` and the `EverySpec` / `SetHasSpec` assumptions of T-P2-11b.
2. For any use of the opaque `filter` external (`meet`), state a NAMED hypothesis in the style of `EverySpec` (its specification as a satisfiable property with a witness), never an axiom and never silently.
3. Prove `mem_dedupStrings` for the emitted dedup (`JsSet.values (JsSet.ofValues ..)` filtered to string keys).
4. Write `.plan/reports/P2-proof-port/T-P2-21.md`.

## Acceptance criteria

- [ ] `~/.elan/bin/lake build TsLeanProofs` and `node scripts/check-lean-axioms.mjs TsLeanProofs` exit 0 (no `sorry`, no axiom)
- [ ] `join_dominates_left`, `join_dominates_right` stated over the emitted `join`, with the integral-level precondition
- [ ] every hypothesis about an external is named, satisfiable (witness in the report) and listed
- [ ] `pnpm check` exits 0

## Pitfalls

- Shape types are coarser than TS: do not rely on `Record_RecordCompartmentsLevel`'s Lean type for more than its two fields.
- Do not weaken to a trivial statement (an unsatisfiable precondition); the reviewer checks satisfiability.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-proof-21 · claimed → in-progress
- Did: `proof/TsLeanProofs/SecurityLabel.lean` gains `dedupStrings`, `mem_dedupStrings`, `join_eq`, `join_dominates_left/right`, `join_witness`, `join_nan_level_not_dominates`, `join_frac_level_fails`, `FilterSpec`, `meet_eq`, `meet_lower_bound_left/right`. Report `.plan/reports/P2-proof-port/T-P2-21.md`.

### 2026-09-29 · omp-proof-21 · in-progress → review
- Acceptance: `lake build TsLeanProofs` exit 0; `check-lean-axioms TsLeanProofs` clean (32 files, 212 decls); `join_dominates_left/right` stated over emitted `join` with integral-level precondition (NaN/frac counter-witnesses proved); only external hypothesis is `FilterSpec` (meet only, satisfiable by `TsLean.Array.filterM`, listed in report); `pnpm check` exit 0 (load 35).
- Open: none blocked. Legacy `join_upper_bound`/`meet_lower_bound`/absorption belong to the LabelLattice module (already ported).

### 2026-09-29 · omp-reviewer · review → done
- Reviewed: every theorem statement read against the emitted `join`/`meet`/`labelDominates` (`lean/TsLeanCorpus/Apps/SecurityLabel.lean`): `join_eq`, `join_dominates_left/right`, `meet_eq`, `meet_lower_bound_left/right` are over the emitted constants, integral-level precondition kept, `EverySpec`/`SetHasSpec`/`FilterSpec` named and satisfiable (`filterM` has the external's exact signature), NaN and fractional counter-witnesses proved.
- Commands (worktree `../tsl-T-P2-21`, load 55-74 from unrelated processes): `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests` exit 0; `check-lean-axioms` TsLean 1061 decls / TsLeanCorpus 1324 / TsLeanProofs 212, all clean; `#print axioms` on all 10 new theorems: only propext, Classical.choice, Quot.sound (`join_eq`: propext, Quot.sound; `join_frac_level_fails`: propext); `pnpm check` exit 0 (755 tests, 1 attempt, no timeouts); `check-plan` 175 tasks valid; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-lean-grids --check` twice byte-identical; `check-registries`, `check-links`, `check-ccr`, `check-dod-table` OK.
- Decision: approved, merged ff-only.
- Open: T-P2-22 (re-base proofs on the array facade) must re-prove `FilterSpec`-dependent `meet_*` theorems.
