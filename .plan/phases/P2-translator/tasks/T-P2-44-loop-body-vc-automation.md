---
id: T-P2-44
title: "`tsl_vcgen` closes an emitted loop body without manual unfolding: JsNum leaf specs and a let-transparent `tsl_finish`"
phase: P2
lane: lean
status: done
owner: claude-impl-p244
claimed_at: 2026-09-30T12:03Z
size: M
priority: normal
depends_on: [T-P2-35]
human_gate: null
touches:
  - "lean/TsLean/Spec.lean"
  - "lean/TsLean/Num.lean"
  - "lean/TsLean/Tests/Facade.lean"
  - "lean/TsLean/Examples/EmittedLoopProofs.lean"
  - "lean/TsLean/Examples/Loop.lean"
kpis: [TSL-C1, TSL-E4]
adrs: [ADR-EL-011]
evidence: []
ccr: null
---

# T-P2-44 — Loop-body verification conditions close with the facade alone

> **Filed by:** T-P2-35 (omp-lean-235), 2026-09-30.

## Goal

`sumBelow_spec` in `lean/TsLean/Examples/EmittedLoopProofs.lean` closes with `tsl_vcgen [sumBelow]`, `case V => …`, `case hinit => …` and `tsl_finish` plus arithmetic, with no `simp (config := { zetaDelta := true }) only [JsNum.lt, JsNum.add_int_safe …]` step.

## Why

T-P2-35 registered the loop rule `TsLean.Loop.run_spec` with `@[tsl_spec]`: `tsl_vcgen` now applies it to every `Loop.run` of an emitted function and leaves the `Variant`, `hinit` and `hbody` goals. The `hbody` goal still needs a manual step, for two reasons:

1. No JsNum operation has a spec lemma, so the generator stops at `wp⟦JsNum.lt i n⟧ …` and the user unfolds `JsNum.lt`/`JsNum.add` by hand.
2. The generator introduces the loop-state projections as let-bound locals (`i✝ : JsNum := (JsNum.int k, JsNum.int t).fst`), which `simp_all` inside `tsl_finish` does not see through; the proof needs `zetaDelta := true`.

## Deliverables

- `Num.lean` or `Spec.lean`: `@[tsl_spec]` triples for `JsNum.lt/le/gt/ge/strictEq` on `int` operands and `JsNum.add/sub/mul` under the `safeInt` premises (EL-COMP-006 §3), stated for an arbitrary postcondition like `TsLean.Lib.Effect.succeed_spec`.
- `Spec.lean`: `tsl_finish` reduces let-bound locals (`zetaDelta`) before `simp_all`, documented in the facade's stable surface.
- `EmittedLoopProofs.lean`: `sumBelow_spec` without the manual unfolding.

## Acceptance criteria

- [x] `sumBelow_spec` proved with the facade only — `grep -c zetaDelta lean/TsLean/Examples/EmittedLoopProofs.lean` → 0
- [x] every existing example and test still builds — `~/.elan/bin/lake build TsLean TsLean.Tests TsLean.Examples` → exit 0
- [x] `node scripts/check-lean-axioms.mjs TsLean` and `… TsLean.Examples` clean
- [x] `pnpm check` exits 0

## Handoff log

### 2026-09-30T13:20Z · claude-impl-p244 · in-progress → review
- Did: `lean/TsLean/Spec.lean` — JsNum leaf triples for an arbitrary postcondition over the `JsResult` post-shape (`TsLean.JsNum.ResultShape`). Registered `@[tsl_spec]`: `lt/le/gt/ge/strictEq_int_spec` and `neg_int_spec`, `mod_int_spec` (exact on every `int` pair, no premise; `mod` by 0 → `NaN`); `add/sub/mul_int_spec` under the named EL-COMP-006 §1 premises `hi hj hij` (`tsl_vcgen` leaves them as goals); `failModel_spec`, `throwJs_spec` (exact). Not registered: `add/sub/mul_int_exact`, which state every `int` row including the `unsafeNumber` failure (`tsl_vcgen [-JsNum.add_int_spec, JsNum.add_int_exact]`). NaN/±Infinity/`frac` operands have no registered spec, so the operation stays visible (or reduces to its `failModel`). `tsl_finish` is now `mleave <;> simp_all +zetaDelta <;> try grind`; the facade's stable-surface docstring documents both and the loop-body pattern.
- Why a second `tsl_vcgen` in the loop body: `run_spec` produces `hbody` while `V` is still a metavariable, so the state is abstract there (`i✝ := st.fst`) and no `int` spec can match. After `obtain ⟨k, t, rfl, …⟩ := hst`, `i✝ := (JsNum.int k, JsNum.int t).fst`, which the spec lookup matches as `.int k` (checked). `sumBelow_spec` is now `tsl_vcgen [sumBelow]`, `case V`, `case hinit`, and in `hbody`: `obtain`, an arithmetic `hsafe` fact, `tsl_vcgen`, `tsl_finish`, and one `exact` for the invariant and measure. `tsl_finish` discharges the safety premises from `hsafe`.
- Also changed (added to `touches`): `lean/TsLean/Examples/Loop.lean` `checkedAdd_spec`. Its old proof unfolded `JsNum.add` after `tsl_vcgen`, and `add_int_spec` now steps over the addition. The proof is now `tsl_vcgen [checkedAdd]; tsl_finish`. No statement changed: a pp.all dump of every declaration in Spec, Num, Loop, Lib.Effect, Tests.Facade, Tests.Effect and Examples.{EmittedLoopProofs, Loop, Throw, EarlyReturn} on `main` and on the branch differs only by additions (the new specs and Facade tests). TsLeanProofs and the corpus are untouched: verify still reports 589 PROVEN, 0 UNPROVEN, and the digest is byte-identical.
- Tests (`lean/TsLean/Tests/Facade.lean`): `cmp_int_specs` and `arith_int_specs` (every registered JsNum spec); `add_unsafe_exact` (the unsafe row gives `unsafeNumber` through the exact triple); `lt_frac_fails` (`frac` gives `nonIntegral`, never a value); `finish_sees_lets`, which fails with the old `simp_all` ("simp_all made no progress", checked).
- Acceptance: `grep -c zetaDelta lean/TsLean/Examples/EmittedLoopProofs.lean` → 0; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → exit 0 (241 jobs); `check-lean-axioms` TsLean / TsLean.Examples / TsLeanProofs / TsLeanCorpus / TsLeanCorpus.Oracle → clean; `pnpm check` → exit 0; `pnpm tsc -p packages/tsconfig.json` → 0; `gen-loop-examples.mjs --check` → 0; `ts-lean verify --gate` → pass (589/589 PROVEN), `--digest` regenerated byte-identical; check-registries / links / ccr → 0; `check-plan` → 261 tasks valid.
- CCR: none. No normative spec doc changes: BEH-EL-004 already names `tsl_finish` as the stable closing stage, and ADR-EL-011 does not spell out its expansion.
- Open: `div`/`floorDiv`/`truncDiv`/`pow` keep their rewrite lemmas only. Registered triples for them would need premises (divisibility, non-zero divisor) that fail on reachable rows such as `frac` quotients and `signOfZero`, so they were left out on purpose. Exact `if`-form triples for them are possible follow-up work if a proof needs them.

### 2026-09-30T15:40Z · claude-reviewer-p244 · review → done
- Rebased onto main (`8da9e8ec`, after T-P2-55 / T-P3-14 plan commits): no conflicts; all commands below re-run after the rebase and after the reviewer commit.
- Faithfulness: each registered triple restates a model row of `Num.lean` (kernel-proved, axiom audit clean), and those rows agree with the Node grid (`Tests/GridNum.lean`): `neg (.int 0)` is `int 0` because the model folds both zeros (§2) — the grid row `neg 0 → int 0` is Node's `-0` decoded by `BigInt(-0) = 0n`, and every zero-sign observer (`i / 0`, `±∞ / 0`) fails `signOfZero`, so no spec can derive a false fact from the fold; `mod` is `Int.tmod` (grid rows `-1 % 1 → int 0`, i.e. JS `-0` folded; `-7 % 2 = -1`); `strictEq` on ints is mathematical equality (`-0 === 0` is `true`); comparisons exact. `add/sub/mul_int_exact` state the `unsafeNumber` row; `sub_int_exact`'s `-j` side condition checked.
- Completeness (noted, documented, not a soundness issue): on `int` operands with an unsafe sum/product the registered `add/sub/mul_int_spec` still applies and leaves a false `safeInt` goal (probed: `MAX_SAFE + 1` leaves `safeInt (MAX_SAFE + 1)`); the escape is `tsl_vcgen [-…_int_spec, …_int_exact]` (Facade `add_unsafe_exact`). The facade docstring now says so. No registered spec shadows another (one spec per operation on `int` operands).
- `tsl_finish` `+zetaDelta`: used only in `lean/TsLean/{Spec,Tests/Effect,Tests/Facade,Examples/Loop,Examples/EmittedLoopProofs}.lean`; TsLeanProofs and the corpus use neither `mvcgen` nor `tsl_finish`. Full Lean build ≈ 35 s wall; no heartbeat/timeout options added or changed.
- pp.all statement dump (every constant of Spec, Num, Loop, Lib.Effect, Tests.Facade, Tests.Effect, Examples.{EmittedLoopProofs, Loop, Throw, EarlyReturn}) on main vs the branch: additions only (the new specs and tests; the one `<` line is a sort-position artifact of a multi-line entry, byte-identical).
- Fixed on branch (commit `90ab89f1`) — the div/floorDiv/truncDiv/pow residual, no scope-down: registered `@[tsl_spec]` exact `if`-form triples `div_int_spec`, `floorDiv_int_spec`, `truncDiv_int_spec`, `pow_int_spec` on `int` operands, no premise, every `int` row of the model (unsafe operand → `unsafeNumber`; `0/0` → `NaN`; `i/0` → `signOfZero`; exact quotient `Int.tdiv`/`Int.fdiv`, non-divisible `div` → `frac`; `pow`'s `0**0 = 1`, `1**j`, `(-1)**j` by parity, safe exact power, every other row `unsupported`). Tests in `Tests/Facade.lean`: `div_int_specs` (6/-3, 7/2 = frac, floor(-7/2) = -4, trunc(-7/2) = -3, 0/0 = NaN), `div_zero_fails`, `floorDiv_unsafe_fails`, `div_int_symbolic` and `pow_one_symbolic` (fail with the spec erased — checked), `pow_int_specs`, `pow_unsafe_fails` (2**60), `pow_neg_exp_fails`. Non-`int` operands (NaN, ±∞, `frac`) stay as for every other JsNum spec: no registered triple, the operation stays visible or reduces on concrete constructors.
- Commands: `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → 0 (241 jobs); `check-lean-axioms` TsLean / TsLean.Examples / TsLeanProofs / TsLeanCorpus / TsLeanCorpus.Oracle → clean; `pnpm check` → 0 (156 files, 4229 tests); `pnpm tsc -p packages/tsconfig.json` → 0; `gen-loop-examples.mjs --check` → 0; `pnpm ts-lean verify --gate --report <scratch> --digest <scratch>` → pass, 589 PROVEN / 0 UNPROVEN, digest byte-identical to `packages/cli/test/golden/corpus.report.digest.json`; check-registries / check-links / check-ccr / check-dod-table → OK; `check-plan` → 263 tasks valid.
- Follow-ups: none filed.
