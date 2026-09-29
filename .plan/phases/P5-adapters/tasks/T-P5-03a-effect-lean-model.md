---
id: T-P5-03a
title: "`TsLean.Lib.Effect` Lean model and spec lemmas"
phase: P5
lane: adapters
status: done
owner: omp-adapters-03a
claimed_at: 2026-09-29T00:18Z
size: L
priority: normal
depends_on: [T-P5-01, T-P1-09]
human_gate: null
touches:
  - "lean/TsLean/Lib/Effect.lean"
  - "lean/TsLean/Tests/Effect.lean"
  - "lean/TsLean/Tests.lean"
  - "lean/TsLean.lean"
kpis: []
adrs: [ADR-EL-016]
evidence: []
---

# T-P5-03a — `TsLean.Lib.Effect` Lean model and spec lemmas

> **Status:** `done` · **Size:** L · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-01](T-P5-01-effect-adapter-spec.md), [T-P1-09](../../P1-lean-core/tasks/T-P1-09-spec-facade.md)
> **Unblocks:** [T-P5-03b](T-P5-03b-effect-translate.md)

## Goal

`EffM R E A` (a reader over `JsResult`, with typed failures vs defects), its monad instance, the combinators from the Effect adapter spec, `@[spec]` lemmas and `partial_fixpoint` monotonicity lemmas.

## Why

The Effect-based pilot theorems need a faithful and provable model (ADR-EL-016).

## Read first

- `spec/components/011-effect-adapter.md`
- `lean/TsLean/Spec.lean`

## Deliverables

- the module + tests

## Instructions

1. Keep `EffM` a reader over `JsResult`, so the facade applies unchanged.

## Acceptance criteria

- [ ] `lake build TsLean` and `lake build TsLean.Tests` exit 0
- [ ] the axiom check passes
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Keep `EffFault.fail e` and `EffFault.die` distinct.

## Out of scope

- Translator (T-P5-03b)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-29T02:40Z · omp-adapters-03a · claimed → review
- Did: `lean/TsLean/Lib/Effect.lean` (`TsLean.Lib.Effect`): `EffFault E` (`fail`/`die`, distinct), `Either`, carrier `EffM R E A := R → JsResult (EffFault E) A` with `Monad`/`LawfulMonad`/`WP`/`WPMonad` and `Lean.Order` (`PartialOrder`/`CCPO`/`MonoBind`) instances transported from `ReaderT R (JsResult (EffFault E))`; constructors `succeed`, `throwEffect`/`fail`, `sync`, `service`, `ofJs`, `die`, `outOfModel`; combinators `mapM`, `flatMapM`, `catchFail` (shared core), `catchTag`, `orElse`, `either`, `option`. Re-exported from `lean/TsLean.lean`; tests `lean/TsLean/Tests/Effect.lean` imported from `lean/TsLean/Tests.lean`.
- Lemmas (all axiom-clean): channel distinctness (`EffFault.fail_ne_die`, `fail_inj`, `run_throwEffect_ne_die`); application/run equations for every constructor; `mapM_eq_map`, `flatMapM_eq_bind`, `flatMapM_assoc`, `mapM_mapM` and short-circuit rules for typed failure, defect and model failure; per-combinator success/typed-failure/defect/model rules (`catchTag_*`, `orElse_*`, `either_*`, `option_*`, `catchFail_*`); `run_catchFail_none` (divergence), `catchTag_never`, `catchFail_no_typed_failure`, `either_no_typed_failure`, `option_no_typed_failure`; `@[tsl_spec]` triples `succeed_spec`, `service_spec`, `sync_spec`, `flatMapM_spec`, `mapM_spec`, `throwEffect_spec`, `die_spec`, `outOfModel_spec`; `partial_fixpoint` monotonicity `@[partial_fixpoint_monotone]` for `catchFail`, `mapM`, `flatMapM`, `catchTag`, `orElse`, `either`, `option` (bind/pure covered by core). Tests exercise recursion through each combinator with `partial_fixpoint`, `#guard`s for every §4 row and a `tsl_vcgen`/`tsl_finish` proof (`guarded_spec`) over an Effect.gen-style `do` block with a service port.
- Acceptance: `lake build TsLean TsLean.Tests` → exit 0 (only the expected experimental-`mvcgen` warning and pre-existing `Fixpoint.lean` deprecations); `node scripts/check-lean-axioms.mjs TsLean` → clean (31 files, 1061 declarations); `pnpm check` → exit 0 on the second run (first run: two front tests, corpus-accounting and lower-module, timed out at 5000 ms under load average ~60; both pass alone with `--testTimeout=120000`, so timeout-only).
- Spec findings / proposed corrections (no spec file edited; no CCR):
  1. §2/§4 say defects are "the model-failure channel", but the carrier is `JsResult (EffFault E)`, so a defect must live inside `EffFault`, while `JsFault.model` is the core's separate channel. Implemented as `EffFault.die (defect : TslValue)` plus `JsFault.model` propagating through every combinator. Proposed wording: defects are `EffFault.die`; out-of-model failures (`JsFault.model`) are a third, also uncatchable channel. The spec does not say what a defect carries; `TslValue` (untyped thrown value) chosen, which costs `DecidableEq` on `EffFault`.
  2. §4 `Effect.sync(f)` is `fun r => pure (f r)`: `f` takes the services record, whereas the JS argument is a thunk. Modelled literally as `sync (f : R → A)`; the translator (T-P5-03b) must supply the record-taking form. Proposed: state that `f` receives `R`.
  3. §4 `catchTag`: JS narrows `E` by `Exclude<E, tag>`; Lean keeps `E` (sound, wider) and takes the tag discrimination as `sel : E → Option T`; the spec does not define how the tag is matched in Lean. Proposed: name `sel` as the mapped-union tag projection.
  4. §4 `orElse`/`either`/`option` are typed with a free result error type `E'` (JS `orElse` changes `E`; `either`/`option` have `E = never`, i.e. `E' = Empty`); spec is silent.
  5. §4 `Either.left/right`: no `Either` type exists in the core; defined as `TsLean.Lib.Effect.Either`. Effect 4 spells it `Result`; the translator's type map should pin the name.
  6. §4 lists `Effect.fail` as `throwEffect e`, but no combinator introduces defects (`die`), and `Effect.die`/`Effect.orDie` are not surface rows; `die`/`outOfModel` are library-internal constructors for tests and proofs.
  7. `Effect.all` over a tuple (§7) has no combinator row in §4; it lowers to `flatMapM` chains so needs none in the model.
- Open: none for this task. Next: T-P5-03b can target `TsLean.Lib.Effect` names above.

### 2026-09-29T04:00Z · omp-reviewer · review → done
- Reviewed against Deliverables/Out of scope/touches: diff limited to `lean/TsLean/Lib/Effect.lean`, `lean/TsLean/Tests/Effect.lean`, the two import lines, the task file. 77 theorems counted; matches the spec's §2/§4 carrier and combinator surface (EffFault fail/die distinct, succeed/fail/sync/map/flatMap/catchTag/orElse/either/option, service, ofJs, die, outOfModel).
- Re-ran on the rebased branch (main 46bdd7b): `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests` → exit 0; `check-lean-axioms.mjs TsLean|TsLeanCorpus|TsLeanProofs` → clean (1061/1036/0 declarations); `#print axioms` on flatMapM_assoc, mapM_mapM, catchFail_throwEffect, run_throwEffect_ne_die, sync_spec, flatMapM_spec → only propext/Quot.sound (fail_ne_die: none); generators `--check` (gen-corpus-lean, gen-tsir-goldens, gen-lean-grids) twice → exit 0; check-registries/check-links/check-ccr, `check-plan` → exit 0; `pnpm check` → exit 0 (4m39s, under machine load ~65: 12 orphaned `yes` processes were saturating all cores).
- Spec findings 1–7 accepted as genuine ambiguities; the spec was NOT edited. Findings 2 (sync takes `R`) and 3 (catchTag selector) affect translation. Follow-up task created: T-P5-01b (spec clarifications, rev 1.1, needs its own CCR at claim), and added as a dependency of T-P5-03b.
- Open: none for this task.
