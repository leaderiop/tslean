---
id: T-P2-35
title: "Reasoning principles for `TsLean.Loop.run`: measure termination, value, and a port of the while-loop example to the emitted shape"
phase: P2
lane: lean
status: done
owner: omp-lean-235
claimed_at: 2026-09-30T00:00:00Z
size: M
priority: normal
depends_on: [T-P2-32]
human_gate: null
touches:
  - "lean/TsLean/Loop.lean"
  - "lean/TsLean/Tests/Loop.lean"
  - "lean/TsLean/Examples/**"
  - "lean/TsLean/Examples.lean"
  - "scripts/gen-loop-examples.mjs"
  - "scripts/check-steps/53-loop-examples.mjs"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
  - ".plan/phases/P2-translator/tasks/T-P2-44-*.md"
  - ".plan/phases/P2-translator/tasks/T-P2-42-*.md"
kpis: [TSL-C1]
adrs: [ADR-EL-007, ADR-EL-010]
evidence: []
ccr: CCR-EL-167
---

# T-P2-35 — Proving things about emitted loops

> **Filed by:** T-P2-32 (omp-translate-32), 2026-09-29.

## Goal

A proof about a translated loop (`sumBelow`, the T-P2-32 fixture) closes with the facade: `run_eq_runSpec` (measure-indexed unfolding, the T-P1-10 `whileLoop_eq_whileSpec` pattern) for `TsLean.Loop.run`, termination (`run ≠ none` under a decreasing measure) and total correctness, plus the bridge from the emitted `do`-form body to a state function.

## Why

T-P2-32 lowers every `while`/`for (;;)`/`do … while` to `TsLean.Loop.run` (ADR-EL-010 as amended) and proves only monotonicity (`monotone_run`) and divergence (`run_eq_none_of_invariant`). `TsLean.Fixpoint.whileLoop` (T-P1-10) has the termination/value pattern but a pure guard and no outcome; emitted loops have a fallible test and `Ctl` outcomes. Termination proofs are out of scope of T-P2-32.

## Deliverables

- `Loop.lean`: `runSpec` (step-indexed), `run_eq_runSpec`, `run_run_ne_none`, `run_eq_pure` with the same hypotheses shape as `Fixpoint.lean`.
- `Examples/`: `sumBelow 4 = 6` and `∀ n ≤ bound, sumBelow n` terminates, proved on the EMITTED text (`packages/translate/test/fixtures/loops/input.ts`).

## Acceptance criteria

- [x] `lake build TsLean TsLean.Examples` exits 0; `node scripts/check-lean-axioms.mjs TsLean` clean
- [x] `pnpm check` exits 0
- [x] (assignment) each principle demonstrated on the EMITTED fixture text and each statement checked against fresh Node runs — `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` (merge-gate 35, check-step 53) → exit 0

### 2026-09-30T04:40Z · omp-lean-235 · in-progress → review
- Did: `lean/TsLean/Loop.lean` (imports `Std.Tactic.Do`, `TsLean.Spec`), section `reasoning`, all about the real `Loop.run`: `run_unfold`; early exits `run_eq_throwJs_of_body`, `run_eq_failModel_of_body`, `run_of_body_fault`, `run_of_body_diverges`; divergence under `>>= k` `run_bind_eq_none_of_invariant`; the three-way postcondition `Sat` (+ `Sat_pure/throwJs/failModel/bind`, `Sat.imp`, `Sat_total_iff`) and `StepPost`; the loop rule `run_sat_of_wf` (well-founded induction) / `run_sat_of_measure`; emitted-shape rules `run_bind_eq_of_measure`, `run_bind_sat_of_wf`, `run_bind_run_ne_none`; partial correctness `run_sat_partial` (fixpoint induction, `admissible_flatOrder`) / `ok_of_run_eq_pure`; `runSpec` + `run_eq_runSpec`, `run_run_ne_none`, `run_eq_pure` (the deliverable names, Fixpoint.lean hypothesis shape with an invariant added); facade bridge `wp_apply`, `triple_iff_sat`, `run_triple_wf`, `run_triple`; `Variant` + `@[tsl_spec] run_spec` (tsl_vcgen applies it at every `Loop.run`, leaving `V`/`hinit`/`hbody` goals — a structure so the generator cannot instantiate the invariant with the entry state, which it did with two loose arguments). `lean/TsLean/Tests/Loop.lean`: runSpec guards (fuel 5 → value, fuel 4 → none), `sumBelowBody_four` via `run_eq_runSpec`, `sumBelowBody_terminates` via `run_eq_pure`, `findFirst_ret` via `ok_of_run_eq_pure`, the throw rule. `scripts/gen-loop-examples.mjs` writes `lean/TsLean/Examples/EmittedLoops.lean` = `translateProgram` output of `packages/translate/test/fixtures/loops/input.ts` (+ its shapes, nested in `namespace TsLean.Examples.EmittedLoops` so the `TsLeanCorpus.*` names cannot collide with the corpus; bodies byte-for-byte); `--check` byte-compares it and runs every proved statement in fresh Node processes. `lean/TsLean/Examples/EmittedLoopProofs.lean`: `sumBelow_eq` (`0 ≤ m`, `safeInt (m(m-1)/2)` ⇒ `sumBelow (int m) = pure (int (m(m-1)/2))`), `sumBelow_spec` (same as a triple via `tsl_vcgen`), `sumBelow_terminates` (every integral m), `sumBelow_four` (runSpec + rfl), `sumBelow_nonpos`, `sumBelow_nan`; `breakContinue_spec` (every JsNum: int m ↦ `bcSum m` = sum of [0,min(m,5))\{2}, NaN/-Inf ↦ 0, +Inf ↦ 8, frac ↦ model failure); `firstAbove_eq` (a>0, k least with a·2^k>b, a·2^k safe ⇒ a·2^k), `firstAbove_returns_above` (partial: any returned r has r > limit), `firstAbove_zero_diverges` (b ≥ 0 ⇒ none); `forever_diverges` (n ≠ NaN, frac ⇒ none), `forever_nan`, `forever_frac`. `scripts/check-steps/53-loop-examples.mjs` + DoD merge-gate 35 (EL-PROC-02 1.98, planned reservations re-pointed 35–40 → 36–41), spec/README 1.166, CCR-EL-167.
- Acceptance: `~/.elan/bin/lake build TsLean TsLean.Tests TsLean.Examples` → Build completed (41 jobs); `node scripts/check-lean-axioms.mjs TsLean` → 38 files, 1465 declarations, clean; `… TsLean.Examples` → 7 files, 274 declarations, clean; `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` → exit 0 (5 value families agree, 4 divergence calls still running at 5 s after "started"); negative controls: a one-token edit of EmittedLoops.lean → "differs", a wrong closed form (m(m+1)/2) → "Node disagrees", `forever(NaN)` as a divergence call → "did not diverge"; generator run twice (second under TZ=Asia/Tokyo LC_ALL=C) → identical sha1; `node spec/scripts/check-dod-table.mjs` → 35 rows / 22 steps agree; check-registries/links/ccr → OK; `node scripts/check-plan.mjs` → valid (warnings: spec/README.md append-only overlaps only); `pnpm check` → EXIT=0 (vitest 141 files / 4006 tests; machine load avg ~40 from unrelated processes, no timeout failures).
- Evidence: this branch; `scripts/gen-loop-examples.mjs --check` output in the pnpm check log.
- Deviations: (1) CCR-EL-167 reserved in a separate `plan(ccr)` commit on main (9436f3d), not in the claim commit — the DoD row became necessary when check-dod-table rejected the new check-step. (2) touches extended: `scripts/gen-loop-examples.mjs`, `scripts/check-steps/53-loop-examples.mjs`, `spec/process/definitions-of-done.md`, `spec/README.md` (append-only rows), the two follow-up task files. (3) The "bridge from the emitted do-form body to a state function" is not needed: the emitted-shape rules are `apply`d to the unfolded function and unify body and continuation from the goal, so the proofs compute the real body per state. (4) `tsl_spec` registration of the loop rule uses a `Variant` structure (see Did). No change to `packages/translate`.
- Open: T-P2-44 (JsNum leaf `@[tsl_spec]` lemmas + let-transparent `tsl_finish`, so `sumBelow_spec` needs no manual `zetaDelta` unfolding); T-P2-42 (emitted unused monadic binders warn: `failWith_10`, `guard_52`, `guard_140`).
- Next: merge-gate 35 couples `EmittedLoops.lean` to translator emission of the loop fixture — any change to that emission (e.g. T-P0-52 adding fixture functions, T-P2-40/T-P2-42) must rerun `node --experimental-strip-types scripts/gen-loop-examples.mjs` and rebuild `TsLean.Examples`; the proofs refer only to function names and `unfold`, not to temporaries or loop numbers (verified: T-P0-58's `«t#2»` rename changed only `shadow` and no proof). The mvcgen "experimental" warning in `sumBelow_spec` is the expected TSL-E4 warning.

### 2026-09-30T04:20Z · omp-reviewer · review → done
- Decision: **approved**, merged ff-only.
- Reviewer fixes (recorded): rebased on main 3aab7a1 (spec/README Change History conflict with T-P0-52's 1.166: this entry is now **1.167**, Revision 1.167; EL-PROC-02 1.98 unchanged, no collision); `EmittedLoops.lean` regenerated after T-P0-52 grew the loop fixture (bump, caseJumps, caseThrow, …; temporaries renumbered) — every proof builds unchanged; follow-up **T-P2-41 renumbered to T-P2-44** (main's T-P2-41 is T-P0-52's follow-up, T-P2-43 is on tsl/T-P2-10; T-P2-42 was free and is kept), id/heading/touches/Open references fixed (the commit message of the filing commit still says T-P2-41: history, not rewritten).
- Soundness: every lemma is about the real `Loop.run` (`run.eq_def`, `run.fixpoint_induct`); `runSpec` is a separate structural def, `run_eq_runSpec` proves equality under the measure. `run_sat_partial` uses Lean's generated `run.fixpoint_induct` with `admissible_pi_apply` + `admissible_flatOrder` (the predicate holds at ⊥ = `none` because `div := True`) — the standard principle, no shortcut. `#print axioms` dump of all 64 new named declarations (Loop, EmittedLoopProofs, Tests/Loop): 37 × {propext, Classical.choice, Quot.sound}, 6 × {propext, Quot.sound}, 2 × {propext}, rest none. No sorry/native_decide/implemented_by.
- `tsl_vcgen` probes (scratch file importing `TsLean.Examples.EmittedLoopProofs`): wrong closed form m(m+1)/2 with the original proof → error; `tsl_vcgen [sumBelow] <;> try tsl_finish` on `sumBelow 3 = 100` → unsolved `V`, `hinit`, `hbody` (the `Variant` is never synthesized); trivial invariant/measure 0 → unsolved `hbody`; wrong-sign invariant t = k(k+1)/2 → unsolved `hbody`; control `sumBelow_spec 3` → closes.
- Node probes: the safe-range boundary of `sumBelow` is m = 2^27 (not 2^26): Node 9007199187632128 = `sumBelow_eq 134217728` instantiated in Lean; at 2^27+1 the premise `safeInt` is false (decide), JS first rounds at 2^27+2, and the model's step there is `failModel unsafeNumber` (#eval), never a rounded value. `breakContinue(+Infinity)` = 8 in Node = `breakContinue_spec posInf`. `firstAbove(3, 2^52)` = 6755399441055744, `firstAbove(1, 2^52-1)` = 2^52, `firstAbove(5, 2^52+7)` = 5·2^50 in Node, the first two instantiated from `firstAbove_eq` in Lean; `firstAbove(1, 2^53)` = 2^54 is outside `hsafe` (no theorem). `forever_frac` is stated and documented as a model boundary (model fails, JS diverges; the check-step confirms JS divergence); no theorem claims divergence there.
- Gate 35 negative controls: one-token edit in `EmittedLoops.lean` (sumBelow `int 1` → `int 2`) → `--check` exit 1 ("differs") and `lake build TsLean.Examples` exit 1; `sumBelow_four` stated as 7 → build exit 1; both reverted. Generator run 3× (third under TZ=Asia/Tokyo LC_ALL=C) → identical sha1 b9e6fff2. Coupling to emission: documented in the file header, the `--check` failure message (names the regeneration command and the proofs file) and the Next line above.
- Gates (worktree, rebased): `lake build TsLean TsLean.Tests TsLean.Examples TsLeanCorpus TsLeanProofs tsl-oracle` → 241 jobs OK; `check-lean-axioms` TsLean 1465 / TsLean.Examples 290 / TsLeanCorpus 2398 / TsLeanCorpus.Oracle 495 / TsLeanProofs 900 declarations → clean; `pnpm tsc -p packages/tsconfig.json` → 0; `pnpm check` → exit 0 (142 files / 4016 tests; load avg 37–85 from unrelated processes); `gen-loop-examples --check` → 0 standalone and inside pnpm check; check-registries/links/ccr (163/163)/dod-table (35 rows, 22 steps) → OK; `check-plan` → valid (append-only README overlap warnings only).
- Findings (non-blocking): (low) the divergence probes' 5 s timeout counts from spawn, so a >5 s fixture load on a very loaded machine would fail the gate closed (red, never falsely green); (low) the renamed early-exit lemmas avoid shadowing `TsLean.run_throwJs`/`run_failModel` inside `namespace Loop` — no merged proof referenced any removed name (none was removed).
