---
id: T-P2-119
title: "Proof port: the 5 IterativeJsonDepthGuard loop theorems over the emitted loop (T-P1-10 pattern)"
phase: P2
lane: translate
status: review
owner: wf73-impl-T-P2-119
claimed_at: 2026-12-13T17:03Z
size: M
priority: normal
depends_on: [T-P2-23, T-P0-79]
human_gate: null
touches:
  - "proof/TsLeanProofs/IterativeJsonDepthGuard.lean"
  - ".plan/reports/P2-proof-port/T-P2-119.md"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
ccr: null
---

# T-P2-119 — IterativeJsonDepthGuard loop theorems

> **Status:** `review` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Found by:** wf48-impl-T-P2-23 (2026-12-12): the 5 of 45 JSON theorems T-P2-23 could not state, because the loop is refused.

## Goal

Once T-P0-79 emits `iterative-json-depth-guard#exceedsJsonDepth` (the `while` loop over an explicit stack), prove the 5 legacy
theorems over THE LOOP, never over a recursive resynthesis: `exceedsJsonDepth .null m = JsNum.gt (.int 0) m` (restating
`exceedsJsonDepthRec_leaf_null`, J5), `exceedsJsonDepth_arr_empty` / `_obj_empty` (premise `JsNum.gt (.int 0) m = pure false`,
witness `(-1)`, J1), and budget monotonicity (`exceedsJsonDepthRec_mono` restated as a stack invariant, `exceedsJsonDepth_mono` at the
one-frame stack). If T-P0-79 ends with the refusal recorded as final, this task is dropped with that reason.

## Read first

- `.plan/reports/P2-proof-port/T-P2-23.md` (IterativeJsonDepthGuard table) and `T-P2-11h.md` (J1-J5 plans).
- `proof/TsLeanProofs/JsonDepthGuard.lean` (`rec_mono_core`, the JsNum facts `lt_of_le_lt`, `lt_ok`, `add_one_ne_frac`, the
  `frac`-corner handling) and a T-P1-10 loop proof (termination measure + invariant).

## Acceptance criteria

- [x] `~/.elan/bin/lake build TsLeanProofs` and `node scripts/check-lean-axioms.mjs TsLeanProofs` exit 0
- [x] the 5 theorems proved over the emitted loop's unfolding equation (termination measure: total size of the stacked values;
  invariant: budget-`m2` `true` from a stack implies budget-`m1` `true` from the same stack), each listed in the report
- [x] the digest regenerated (`pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest
  packages/cli/test/golden/corpus.report.digest.json`, gate `packages/cli/test/verify.test.ts`), claims changes justified (R3)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-13T18:05Z · wf73-impl-T-P2-119 · claimed → in-progress → review
- Note: the orchestration prompt framed this as a change request, but no worktree, branch or review entry existed and the task was `status: todo`; it was claimed fresh (plan commit bf77b32c4 on `main`, under the lock, `--check-trackers` exit 0), worktree `../tsl-T-P2-119`, branch `tsl/T-P2-119-iterative-json-loop-proofs`.
- Did: `proof/TsLeanProofs/IterativeJsonDepthGuard.lean` proves the 5 BLOCKED theorems over the emitted loop (T-P0-79): `unfold_eq` (`exceedsJsonDepth root m = Loop.run (body m) [⟨root, 0⟩] >>= after`, by `rfl` against the verbatim emitted iteration), `body_snoc`/`body_nil` (one iteration), `exceedsJsonDepth_null` (legacy `_leaf_null`, J5), `exceedsJsonDepth_arr_empty`/`_obj_empty` (J1 premise, witness `_arr_empty_neg` at `-1`), `exceedsJsonDepth_stack_mono` (legacy `exceedsJsonDepthRec_mono` as the stack invariant), `exceedsJsonDepth_mono` (at the one-frame stack). Added: `exceedsJsonDepth_terminates`, `run_eq_fuel`, `exceedsJsonDepth_nested_zero`, `exceedsJsonDepth_other_fails` (J6). Report `.plan/reports/P2-proof-port/T-P2-119.md`.
- Deviations for the reviewer:
  1. Termination measure: weighted stack size `Σ (sizeOf v + 1)!`, not the plain total size. With duplicate keys in `Unknown.obj` (`getProp` returns the first binding) the plain sum does not decrease on every Lean value. Evidence and argument are in the report ("Deviation"). The invariant is exactly as the acceptance states. The proof is fuel induction on `runSpec`, tied to `run` by the measure (`run_eq_fuel`).
  2. Touches amended (§6.3): `.reports/tsl/verify/report.json` is rewritten by the acceptance's own digest command (precedent T-P6-20, T-P0-27, T-P0-31). No claimed/in-progress/review task lists it (checked on `main` with grep over the active task files).
- Acceptance (TMPDIR=$PWD/.tmp, load 16-35):
  - 1: `~/.elan/bin/lake build TsLeanProofs` → "Build completed successfully (90 jobs)", exit 0; `node scripts/check-lean-axioms.mjs TsLeanProofs` → clean, exit 0. `#print axioms` on `exceedsJsonDepth_mono`, `_stack_mono`, `_terminates`, `_null`, `_arr_empty`, `_obj_empty` → `propext`, `Classical.choice`, `Quot.sound` only.
  - 2: the 5 theorems are listed in the report's table with their new names.
  - 3: `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 743/743 PROVEN, TSL-C3 218/320 (68.13 %). A second run is byte-identical (sha256 of the digest and the report unchanged). R3 claims part (`main` vs branch): `verdict`, `steps` and `register` unchanged. `theorems`: +43 `TsLeanProofs.IterativeJsonDepthGuard.*`, all PROVEN, 0 removed. `summary`: theorems/proven 700 → 743, theoremsAboutNoDeclaration 139 → 154, declarationsWithProvenTheorems 167 → 169. The TSIR and Lean generators' inputs are unchanged: `gen-tsir-goldens --check` → 52 byte-identical, `gen-corpus-lean --check` → 148 byte-identical.
  - 4: "`pnpm check` exits 0": deferred to §9 step 5 (or the merge train).
- Pre-review gate: `npx vitest run packages/cli` → exit 0, 31 files, 879 passed. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 76-lake-proofs` → exit 0. No other check-step input changes: no TSIR, translator output, refusal code or extraction outcome changes.
- Cheap gates: `pnpm typecheck:packages` → exit 0. `node scripts/check-front-hygiene.mjs` → ok. `node scripts/check-plan.mjs` → exit 0, 690 tasks valid (1 warning: the known T-P2-125/T-P2-64 overlap). Generators `--check` as above.
- Implementer mutations (proof-level; each applied, `lake env lean` on the proof file, restored; the corpus module rebuilt after M1-M3): M1 emitted `return false` → `return true` → killed by `unfold_eq`. M2 emitted `JsNum.gt` → `JsNum.ge` on the depth test → killed by `unfold_eq`. M3 emitted array child `+ 1` → `+ 0` → killed by `unfold_eq`. M4 `exceedsJsonDepth_mono` premise flipped → killed (type mismatch). M5 `_arr_empty` conclusion → `true` → killed. M6 `_null` result `gt` → `ge` → killed. M7 weight `(n+2)·wt n` → `(n+1)·wt n` → killed by `mu_lt_wt`. Survivors: none.
- No tracker edited on the branch. baseline-only: n/a (no full gate). Flakes: none.
- Open: none. T-P2-EXIT can count IterativeJsonDepthGuard as 7/7.
