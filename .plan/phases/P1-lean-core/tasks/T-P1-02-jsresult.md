---
id: T-P1-02
title: "JsResult carrier, JsFault, ModelError"
phase: P1
lane: lean
status: review
owner: codex-p1-02
claimed_at: 2026-09-26T11:19:51Z
size: M
priority: normal
depends_on: [T-P1-01]
human_gate: null
touches:
  - "lean/TsLean/Result.lean"
  - "lean/TsLean/Tests/Result.lean"
  - "lean/TsLean.lean"
  - "lean/TsLean/Tests.lean"
kpis: []
adrs: [ADR-EL-007]
evidence: [EV-07, EV-21, EV-22]
---

# T-P1-02 — JsResult carrier, JsFault, ModelError

> **Status:** `review` · **Size:** M · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-P1-01](T-P1-01-lake-setup.md)
> **Unblocks:** [T-P1-04](T-P1-04-jsnum-impl-grid.md), [T-P2-01](../../P2-translator/tasks/T-P2-01-translator-skeleton.md)

## Goal

`TsLean.Result` defines `ModelError`, `JsFault ε`, `abbrev JsResult ε α := ExceptT (JsFault ε) Option α`, helpers (`throwJs`, `failModel`, `tryCatch` that catches only `thrown`, `run`, `isOk`, `neverFails`), simp lemmas, and smoke tests showing non-tail `partial_fixpoint` recursion compiles and evaluates.

## Why

The carrier is the one decision everything else builds on (ADR-EL-007). EV-07 and EV-21 established that `ExceptT E Option` is the carrier with both `MonoBind` (for `partial_fixpoint`) and a Std.Do `WP` instance.

## Read first

- [Lean carrier notes](../../../reference/LEAN-carrier-notes.md)
- [EV-07, EV-21, EV-22](../../../../.research/evidence/EVIDENCE-LOG.md)
- Aeneas `backends/lean/Aeneas/Std/Primitives.lean` (Result design; reference only)

## Deliverables

- `Result.lean` with the definitions above and docstrings; **`deriving DecidableEq` on `ModelError`, `JsFault` (given `[DecidableEq ε]`)**, an `instance [DecidableEq ε] [DecidableEq α] : DecidableEq (Except ε α)` (core has none, so `#guard x.run = some (.ok 8)` fails with 'Prop expected Bool' without it), and `instance : Inhabited (JsResult ε α) := ⟨ExceptT.mk none⟩` (required by `opaque` externals whose result type isn't Inhabited). All verified on 4.34.0 (review B9)
- `#guard`/`example` tests: `throwJs` vs `failModel` are distinguishable; `tryCatch` catches `thrown` but **not** `model`; a non-tail recursive `partial_fixpoint` def evaluates (`some (.ok 3)`); a divergent def's `run` is `none` (by construction, not by evaluation)

## Instructions

1. `tryCatch (x : JsResult ε α) (h : ε → JsResult ε α)`: model failures must propagate. Catching them would let a program 'recover' from leaving the verified model, which is unsound.
2. Prove small simp lemmas: `run (pure a) = some (.ok a)`, `run (throwJs e) = some (.error (.thrown e))`, the `bind` laws via `ExceptT` lemmas.

## Acceptance criteria

- [x] `~/.elan/bin/lake build TsLean` exits 0
- [x] `node scripts/check-lean-axioms.mjs TsLean` exits 0
- [x] the tests in `Tests/Result.lean` pass (they're `#guard`s, so the build fails otherwise)
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't define JsResult with `OptionT Id`: it has no `MonoBind` (EV-21 table).

## Out of scope

- WP/spec facade (T-P1-09)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-26T15:54Z · codex-p1-02 · in-progress → review
- Did: added `TsLean.Result` with the `ExceptT (JsFault ε) Option` carrier, catchable `thrown` versus uncatchable `model` faults, `ModelError`, the required `DecidableEq (Except ε α)` and divergent `Inhabited (JsResult ε α)` instances, observation/predicate helpers, and simp lemmas for pure, throws, model failures, bind, and catch behavior. Added an imported guard suite covering fault distinction, catch soundness, a non-tail `partial_fixpoint`, explicit divergence, the opaque-external inhabitant, `isOk`, and `neverFails`.
- Acceptance: `~/.elan/bin/lake build TsLean` → exit 0 (`4` jobs); `~/.elan/bin/lake build TsLean.Tests` → exit 0 (`4` jobs, all `#guard`s passed); `node scripts/check-lean-axioms.mjs TsLean` → exit 0 (`4` source files, `90` declarations, clean); `pnpm check` → exit 0 (`47` deterministic legacy fixtures plus qadi, `55` test files / `287` tests, TsLean library/tests and axiom gate green, package typecheck passed); `node scripts/check-plan.mjs` → exit 0 (`146` tasks valid); `git diff --check` → exit 0; `git diff --name-only main...HEAD` → this task file plus exactly the four declared deliverable paths.
- Evidence: implementation commit `1845954`; the test module builds the required non-tail recursive `countDown` to `some (.ok 3)`, constructs divergence directly as `ExceptT.mk none`, and proves by guards that `tryCatch` handles `.thrown` but preserves `.model`.
- Deviations: none. No spec files or generators changed, so CCR/spec gates and generated-output determinism are not applicable; repeated Lean builds were green and produce no committed output.
- Open: none.
- Next: an independent reviewer should inspect the carrier/fault semantics and instance scope, rerun every acceptance command from a fresh checkout, then rebase and merge if approved.

### 2026-09-26T16:02Z · codex-review-p1-02 · review → approved
- Did: independently inspected the `ExceptT (JsFault ε) Option` carrier, fault/catch semantics, global `DecidableEq (Except ε α)` implementation, divergent inhabitant, simp lemmas, non-tail `partial_fixpoint`, and imported guard coverage. The implementation matches ADR-EL-007 and the carrier notes; model failures cannot be caught and divergence remains distinct from faults.
- Acceptance: `~/.elan/bin/lake build TsLean` → exit 0 (`4` jobs); `~/.elan/bin/lake build TsLean.Tests` → exit 0 (`4` jobs, all guards passed); `node scripts/check-lean-axioms.mjs TsLean` → exit 0 (`4` source files, `90` declarations, clean); `node scripts/check-plan.mjs` → exit 0 (`146` tasks valid); `git diff --check` → exit 0; `pnpm check` → exit 0 (`47` deterministic fixtures plus qadi, `55` test files / `287` tests, TsLean builds/axiom audit and package typecheck passed).
- Scope: `git diff --name-only main...HEAD` contains only this task file and the four declared Lean deliverable paths; no spec, generated, or out-of-scope files changed.
- Findings: none.
- Open: none. Approved for rebase, final full-gate rerun, and fast-forward merge.
