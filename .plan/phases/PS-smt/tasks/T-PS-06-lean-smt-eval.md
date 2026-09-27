---
id: T-PS-06
title: "Evaluate lean-smt (cvc5) for kernel-checked SMT goals"
phase: PS
lane: lean
status: review
owner: omp-lean-p1-06
claimed_at: 2026-09-27T09:47Z
size: M
priority: normal
depends_on: [T-P1-09]
human_gate: null
touches:
  - ".plan/reports/PS-lean-smt-eval.md"
kpis: [TSL-E6]
adrs: [ADR-EL-015]
evidence: []
---

# T-PS-06 — Evaluate lean-smt (cvc5) for kernel-checked SMT goals

> **Status:** `todo` · **Size:** M · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-P1-09](../../P1-lean-core/tasks/T-P1-09-spec-facade.md)
> **Unblocks:** [T-PS-EXIT](T-PS-EXIT-ps-exit.md)

## Goal

A written evaluation of lean-smt (cvc5 with proof reconstruction): does it build on our Lean pin without Mathlib, which `TsLean` VC shapes it closes, how fast, with what proof sizes, and a recommendation for H-6.

## Why

Doc 11: Z3 answers can't become PROVEN, but cvc5 via lean-smt produces kernel-checked proofs. It's a potential automation win for TSL-E6, with a toolchain-lag risk (lean-smt on Lean 4.33 vs our 4.34, R-5).

## Read first

- https://github.com/ufmg-smite/lean-smt
- lean-smt paper arXiv 2505.15796
- [DECISIONS-NEEDED H-6](../../../DECISIONS-NEEDED.md)

## Deliverables

- the report (a build log, a benchmark on ≥ 20 VCs from the P2 proof port, the axioms of the produced proofs, a recommendation)

## Instructions

1. Evaluate in a scratch Lake project outside the repo. Don't add the dependency to the repo (that's H-6).

## Acceptance criteria

- [x] the report exists, with reproducible commands and numbers
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- If lean-smt needs a different toolchain, measure on that toolchain and state the gap. Don't upgrade the repo.

## Out of scope

- Adopting it (needs H-6)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T10:12Z · omp-lean-p1-06 · in-progress -> review
- Did: wrote `.plan/reports/PS-lean-smt-eval.md` — a hands-on evaluation of lean-smt
  (ufmg-smite, `main` + `no_mathlib`, deps lean-auto `eb9c694` / lean-cvc5 `7e33659`) built
  and benchmarked in a scratch Lake project outside the repo (instruction 1; the repo was
  never modified). Sections: verdict, the H-6 build gate, the 22-VC benchmark from the P2
  proof-port theorems, the axioms of the produced proofs, encoding lessons, the
  recommendation with re-evaluation triggers, honesty notes.
- Acceptance:
  - "the report exists, with reproducible commands and numbers": exists; every claim was
    produced by running the toolchain — build: `no_mathlib` on our pin 4.34.0 FAILS
    (`Smt/Tactic/WHNFConfigurable.lean`: `Lean.Meta.Context.canUnfold?` removed in 4.34;
    370/374 jobs green incl. lean-auto + the cvc5 plugin), on its pin 4.33.0 SUCCEEDS
    (372 jobs, ~198 s cold); benchmark: 22/22 VC shapes (distilled from ChainSafety,
    MatcherEval, DecisionFold, EvaluatorKernels, RolePermissions, SecurityLabel,
    CombiningAlgorithms, PolicyFieldOptions, JsonGetByPath, GroupByHead, IterativeRoleNames,
    NumberGuardErasure, SimplifyPolicy, PredicateAgreement, FieldPathProject,
    PermissionProvenance) closed by `smt` in 2.48 s warm (~34 ms/VC over the 1.74 s import)
    vs 22/22 by `omega`/`simp_all`/`grind` on 4.34.0 in 0.32 s; axioms of a produced proof:
    `[propext, Classical.choice, Quot.sound]` only (kernel-checked, TSL-S5-compatible);
    proof term ~2.3 KB printed for a representative VC. Recommendation: HOLD adoption
    (fails the H-6 pin gate today; no win on the linear/Bool segment the P2 port emits);
    re-evaluation triggers: a ≥ 4.34-compatible release, bitvector VCs from the UInt16
    string model, or nonlinear/quantified port VCs `grind` cannot close.
  - "`pnpm check` exits 0 on the branch, PROTOCOL §7 DoD": `pnpm check` exit 0;
    `node scripts/check-plan.mjs` exit 0; no `spec/` changes → no CCR row; the scratch
    project lives in /tmp, so `git diff --stat main...HEAD` is this report + this task file
    only (== touches); no generator in task so determinism n/a; the report is the
    deliverable, its claims re-verified by the documented commands.
- Evidence: branch `tsl/T-PS-06-lean-smt-eval`, the report commit + this review flip;
  scratch project /tmp/smt-eval-proj and /tmp/core-434 (throwaway, not committed).
- Deviations: none. Note: the benchmark VCs are distilled shapes of the port theorems'
  quantitative cores (the translator has not emitted VC streams yet — inherent to the
  evaluation's timing), flagged in the report's honesty notes.
- Open: none.
- Next: H-6 decision (DECISIONS-NEEDED) takes this report as input; T-PS-EXIT cites it for
  TSL-E6 context; the re-evaluation triggers are stated in §6 so a later agent can act
  without redoing the survey.
