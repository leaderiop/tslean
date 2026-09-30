---
id: T-P2-44
title: "`tsl_vcgen` closes an emitted loop body without manual unfolding: JsNum leaf specs and a let-transparent `tsl_finish`"
phase: P2
lane: lean
status: in-progress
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

- [ ] `sumBelow_spec` proved with the facade only — `grep -c zetaDelta lean/TsLean/Examples/EmittedLoopProofs.lean` → 0
- [ ] every existing example and test still builds — `~/.elan/bin/lake build TsLean TsLean.Tests TsLean.Examples` → exit 0
- [ ] `node scripts/check-lean-axioms.mjs TsLean` and `… TsLean.Examples` clean
- [ ] `pnpm check` exits 0
