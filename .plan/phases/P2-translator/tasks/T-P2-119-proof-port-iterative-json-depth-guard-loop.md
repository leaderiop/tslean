---
id: T-P2-119
title: "Proof port: the 5 IterativeJsonDepthGuard loop theorems over the emitted loop (T-P1-10 pattern)"
phase: P2
lane: translate
status: done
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

> **Status:** `done` · **Size:** M · **Lane:** translate · **Priority:** normal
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
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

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

### 2026-12-13T17:36Z · wf73-rev-T-P2-119 · review → review (approved (train))
- Reviewer (different agent from wf73-impl-T-P2-119). Rebased onto `main` 4a19ed57e (only plan commits since base bf77b32c4; clean rebase, branch head now carries the same single commit).
- §9.1 diff check: 5 files, all inside `touches` (task file + the 4 listed paths). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. No `spec/` change, no CCR needed. No active (claimed/in-progress/review) task lists `.reports/tsl/verify/report.json`, the proof file or the report (grep over active task files on `main`).
- Deviations judged:
  1. Weighted measure: accepted. Reproduced independently (probe `.tmp/rev/R6.lean`, `lake env lean` exit 0): `push [] ⟨.obj [(k, big), (k, .null)], 0⟩ = pure [⟨big,1⟩, ⟨big,1⟩]` by `rfl` (duplicate key pushes the first binding twice), and `sizeOf b + sizeOf b > sizeOf (.obj [(k, b), (k, .null)])` once `sizeOf b > 2·sizeOf k + 10`, so the plain total size does not decrease on every carrier value. The invariant matches the acceptance wording exactly (`exceedsJsonDepth_stack_mono`, checked with `#check`).
  2. Touches amended with `.reports/tsl/verify/report.json`: accepted (the acceptance's own digest command rewrites it; no active task lists it).
  3. Fresh claim framing: accepted (claim commit bf77b32c4 on `main`).
- Acceptance re-run (rebased tree, TMPDIR=$PWD/.tmp):
  - 1: `~/.elan/bin/lake build TsLeanProofs` → "Build completed successfully (90 jobs)", exit 0; `lake env lean proof/TsLeanProofs/IterativeJsonDepthGuard.lean` (forced re-elaboration) → exit 0; `node scripts/check-lean-axioms.mjs TsLeanProofs` → clean, exit 0; `#print axioms` on `exceedsJsonDepth_mono`, `_stack_mono`, `_null`, `_arr_empty`, `_obj_empty`, `_terminates`, `unfold_eq` → `propext`, `Classical.choice`, `Quot.sound` only. `Loop.run_eq_runSpec`, `Loop.run_bind_run_ne_none`, `Loop.run_unfold`, `Loop.run_done` exist on `main` (`lean/TsLean/Loop.lean`), not changed by the diff.
  - 2: `body` compared line by line with the emitted iteration in `lean/TsLeanCorpus/Apps/IterativeJsonDepthGuard.lean`: verbatim; the 5 theorems are in the report table.
  - 3 (R4 + R3): `gen-tsir-goldens --check` → 52 byte-identical; `gen-corpus-lean --check` → 148 byte-identical; `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, 743/743 PROVEN, TSL-C3 218/320 (68.13 %, unchanged), and `git status` clean afterwards (report and digest byte-identical to the branch: no regeneration commit needed). Claims part vs rebased `main`: `verdict`, `steps`, `register` identical; `theorems` +43 (all `TsLeanProofs.IterativeJsonDepthGuard.*`, all PROVEN), 0 removed, 0 status changes; `summary` theorems/proven 700 → 743, theoremsAboutNoDeclaration 139 → 154, declarationsWithProvenTheorems 167 → 169 (the two new declarations are `v:…#exceedsJsonDepth` and its frame record `t:…#RecordDepthValue-76a3302db291`, both now referenced by PROVEN theorems). Justified.
  - 4: "`pnpm check` exits 0": left to the merge train (§9.1), not a solo exception (no §7 (a)/(b) path, not an exit, priority normal).
- Independent mutation probes (none reuse M1-M7; each a probe file under `.tmp/rev/`, `lake env lean`, tree untouched):
  - R0 control: a verbatim copy of the emitted `exceedsJsonDepth` equals `Loop.run (body m) [⟨root,0⟩] >>= after` by `rfl` → passes (probe is meaningful).
  - R1 emitted object-branch child depth `+ 1` → `+ 2` → killed (`rfl` type mismatch).
  - R2 emitted `return ret_18` → `return false` (post-loop ignores the loop's return) → killed.
  - R2b emitted `if (frame).isNone` → `isSome` → killed.
  - R3 `_arr_empty` J1 premise dropped → killed (and the premise-free statement is refuted by `_arr_empty_neg`).
  - R4 `exceedsJsonDepth_mono` premise `hle` dropped → killed.
  - R5 `lt_total_of_le` premise `m2 ≠ +∞` dropped → killed (unsolved goals: the `frac` corner is real).
  - R7 `push` array child `+ 1` → `+ 2` (abstraction drifts from the emission) → killed by `body_snoc`.
  - R8 weight `wt (n+1) = n + 2` (linear, i.e. size-like) → killed (`mu_lt_wt` omega fails).
  - R9 `after` returns `true` on normal exit → killed (`unfold_eq` and dependants).
  - Survivors: none.
- Pre-merge gate (rebased tree): `npx vitest run packages/cli` → exit 0, 31 files, 879 passed (includes the digest gate `packages/cli/test/verify.test.ts`). `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 76-lake-proofs` → exit 0. No TSIR/translator/refusal input changed (generators `--check` above).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0, 692 tasks valid (7 warnings, none about T-P2-119; stale-tracker warning expected on a branch).
- Load during review: 16-52 (waited for < 24 before Lean/vitest runs). Flakes: none. baseline-only: n/a (no full gate; the train runs it).
- Verdict: approved (train). Status stays `review`.
train: ready

### 2026-12-13T18:50Z · wf73-train-1 · review → done
- Merge train wf73-train-1 (§9.1), carrying T-P2-119 alone; boarded on `main` 4a19ed57e with head b95b5c753.
- Stack: detached worktree `../tsl-train-wf73-1`; R4 on the stack top (`gen-tsir-goldens` 52, `gen-corpus-lean` 148, `pnpm ts-lean verify --gate --report … --digest …` verdict pass, 743/743 PROVEN, TSL-C3 218/320 68.13 %): no change, no regeneration commit.
- full gate: train wf73-train-1, `pnpm check` exit 0 on b95b5c753 ("run-check: all steps passed"; vitest 491/492 files passed, the only failures the 3 KNOWN-FAILURE baseline tests of `tests/differential/evaluate-decision.differential.test.ts`, baseline-only).
- Main moved during the gate (4a19ed57e → ab4932903 → 144925388): plan-only commits (5 other task files and `.plan/TRACKER.md`), no package touched. Per §9 step 3: rebased onto 144925388 (clean, tree differs from the gated tree only by those plan files) and re-ran `node scripts/check-plan.mjs` → exit 0, 692 tasks valid (stale-tracker warning expected on a branch).
- Status: done.
