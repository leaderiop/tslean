---
id: T-P1-02
title: "JsResult carrier, JsFault, ModelError"
phase: P1
lane: lean
status: in-progress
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

> **Status:** `in-progress` · **Size:** M · **Lane:** lean · **Priority:** normal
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

- [ ] `~/.elan/bin/lake build TsLean` exits 0
- [ ] `node scripts/check-lean-axioms.mjs TsLean` exits 0
- [ ] the tests in `Tests/Result.lean` pass (they're `#guard`s, so the build fails otherwise)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't define JsResult with `OptionT Id`: it has no `MonoBind` (EV-21 table).

## Out of scope

- WP/spec facade (T-P1-09)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
