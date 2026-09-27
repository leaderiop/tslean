---
id: T-P1-09
title: "`TsLean.Spec` VC facade and example proofs"
phase: P1
lane: lean
status: review
owner: omp-lean-p1-06
claimed_at: 2026-09-27T06:35:44Z
size: M
priority: normal
depends_on: [T-P1-07]
human_gate: null
touches:
  - "lean/TsLean/Spec.lean"
  - "lean/TsLean/Examples.lean"
  - "lean/TsLean/Examples/*.lean"
  - "lean/TsLean.lean"
  - "scripts/check-steps/52-lake-tslean-examples.mjs"
  - "lakefile.toml"
kpis: [TSL-E1, TSL-E4]
adrs: [ADR-EL-011]
evidence: [EV-12, EV-21, EV-22]
---

# T-P1-09 — `TsLean.Spec` VC facade and example proofs

> **Status:** `todo` · **Size:** M · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-P1-07](T-P1-07-array-builtins.md)
> **Unblocks:** [T-P1-10](T-P1-10-fixpoint-reasoning.md), [T-P1-11](T-P1-11-lean-canary.md), [T-PS-06](../../PS-smt/tasks/T-PS-06-lean-smt-eval.md), [T-P1-12](T-P1-12-p1-normative.md), [T-P5-03a](../../P5-adapters/tasks/T-P5-03a-effect-lean-model.md)

## Goal

User proofs use one stable surface: `tsl_vcgen` (today a macro around `mvcgen` + `mleave` + `simp_all` + `grind` with the TsLean spec lemma set), `@[tsl_spec]` registration, and triple notation re-exports. Three example theorems are proved using only the facade: (1) a checked-sum loop (EV-22), (2) a `for…of` with early `return`, (3) a function with `throwJs` on invalid input and its no-fail spec under a precondition.

## Why

`mvcgen` is experimental in 4.34, and the `Std.Do` proof mode was deprecated on 2026-09-24 in favour of `Std.WP`/`vcgen` (EV-12, EV-21, R-1). User proofs must not break when Lean moves (ADR-EL-011).

## Read first

- [EV-22 full proof](../../../../.research/evidence/EVIDENCE-LOG.md)
- [Lean carrier notes](../../../reference/LEAN-carrier-notes.md)
- Lean reference: the mvcgen tactic (https://lean-lang.org/doc/reference/latest/The--mvcgen--tactic/)

## Deliverables

- `Spec.lean` (the facade + docs saying what's stable and what's internal)
- `Examples/Loop.lean`, `Examples/EarlyReturn.lean`, `Examples/Throw.lean` aggregated by `lean/TsLean/Examples.lean` and built by step `52-lake-tslean-examples.mjs` (`lake build TsLean.Examples`)
- a documented migration note: what `tsl_vcgen` will expand to once `Std.WP` ships

## Instructions

1. Start from the EV-22 file. Replace the carrier with `JsResult` and the checked add with `JsNum.add`.
2. The facade tactic must fail loudly (not silently leave goals), so users see where manual help is needed.

## Acceptance criteria

- [ ] `lake build` of the examples exits 0
- [ ] `grep -rn "mvcgen" lean/TsLean/Examples` is empty (examples use the facade only)
- [ ] `node scripts/check-lean-axioms.mjs TsLean` exits 0
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- The `mvcgen` experimental warning is expected. Don't suppress it globally. Record it for TSL-E4.

## Out of scope

- The Std.WP migration itself (triggered by the toolchain upgrade)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T07:20Z · omp-lean-p1-06 · in-progress → review
- Did: `lean/TsLean/Spec.lean` — the facade: `@[tsl_spec]` (alias of Std.Do's `@[spec]`; the name is the stable contract across the Std.WP migration) and `tsl_vcgen` (grammar mirrors `mvcgen`: optional `@[tsl_spec]`/`@[spec]` lemma list + optional single loop invariant; expansion is `mvcgen …` today, `vcgen …` after the toolchain upgrade — documented migration note in the module docstring) plus `tsl_finish` (the closing stage `all_goals (mleave <;> simp_all <;> try grind)`); module docstring separates the stable surface from internals and records the migration note and the expected `mvcgen` experimental warning (TSL-E4, not suppressed). Examples: `Examples/Loop.lean` (EV-22 checked-sum loop ported to `JsResult` + `JsNum.add` with a registered `checkedAdd_spec` leaf and a consumed-prefix invariant), `Examples/EarlyReturn.lean` (`for…of` with early `return`: never-fails spec with a trivial invariant + a concrete value check by computation), `Examples/Throw.lean` (`throwJs` on zero divisor; no-fail spec under the precondition, result `tdiv` or `frac` per §3) aggregated by `Examples.lean`; `scripts/check-steps/52-lake-tslean-examples.mjs` (facade-only grep, `lake build TsLean.Examples`, axiom audits for `TsLean` AND `TsLean.Examples`); `lean/TsLean.lean` gains `import TsLean.Spec`; `lakefile.toml` gains the append-only `[[lean_lib]] TsLean.Examples` stanza.
- Deviation 1 (PROTOCOL §6.3): `lakefile.toml` not in the original touches — `lake build TsLean.Examples` requires the lib stanza; the addition is the §8-sanctioned append-only `[[lean_lib]]` extension point (no existing stanza edited).
- Acceptance: `lake build TsLean.Examples` → exit 0 (9 jobs); `grep -rn "mvcgen" lean/TsLean/Examples` → no matches (exit 1 = clean); `node scripts/check-lean-axioms.mjs TsLean` → "17 source files, 510 declarations, clean" (exit 0); `node scripts/check-lean-axioms.mjs TsLean.Examples` → "4 source files, 51 declarations, clean"; `pnpm check` → exit 0 incl. new step 52 (plan lint, fixture types, determinism, vitest 56 files/293 tests, grid currency, lake builds, axiom audits, package typecheck); step-49/50/51 unchanged and green.
- Evidence: branch tip at the review flip; the `mvcgen` experimental warning reproduced by steps 52's build output and recorded for TSL-E4; EV-22/EV-21/ADR-EL-011 realized as the facade + examples.
- Open: none. (Std.WP migration itself remains out of scope, triggered by T-P1-11.)
- Next: T-P1-10 can pattern its `partial_fixpoint` termination theorems on `Examples/Loop.lean`; T-PS-06 can evaluate lean-smt against these three proofs; T-P1-12 should normalize `tsl_vcgen`/`tsl_finish`/`@[tsl_spec]` as the normative proof surface.
