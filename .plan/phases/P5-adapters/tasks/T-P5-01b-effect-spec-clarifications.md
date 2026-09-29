---
id: T-P5-01b
title: "Effect adapter spec clarifications from the Lean model"
phase: P5
lane: adapters
status: done
owner: omp-adapters
claimed_at: 2026-09-29T19:32Z
ccr: CCR-EL-154
size: S
priority: normal
depends_on: [T-P5-03a]
human_gate: null
touches:
  - "spec/components/011-effect-adapter.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-016]
evidence: []
---

# T-P5-01b — Effect adapter spec clarifications from the Lean model

> **Status:** `done` · **Size:** S · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-03a](T-P5-03a-effect-lean-model.md)
> **Unblocks:** [T-P5-03b](T-P5-03b-effect-translate.md)

## Goal

`spec/components/011-effect-adapter.md` (EL-COMP-011) states exactly what `TsLean.Lib.Effect` (T-P5-03a) implements, so the translator (T-P5-03b) and the proofs (T-P5-04*) target one normative surface. Spec rev 1.1, one CCR row (reserve the next free `CCR-EL-NNN` in the claim commit).

## Why

Implementing §2/§4 surfaced seven ambiguities (T-P5-03a handoff, findings 1–7). The model resolved each conservatively; the spec must say so, otherwise the translator can lower to a different reading. Two are load-bearing for translation (2 and 3).

## Read first

- `lean/TsLean/Lib/Effect.lean` (module doc, `EffFault`, `Either`, `sync`, `catchFail`, `catchTag`, `orElse`, `either`, `option`)
- `spec/components/011-effect-adapter.md` §2, §4, §8
- T-P5-03a handoff log (findings 1–7)

## Deliverables

- EL-COMP-011 revised (rev 1.1) with the wording below (adjust to taste, keep the substance), a Change History entry citing the new CCR, a CCR row in `spec/README.md`.

## Instructions

Proposed corrections, in order of the model's findings:

1. **Defect channel (§2).** Replace "Defects … are the model-failure channel" with: defects are `EffFault.die (defect : TslValue)`, a constructor of the carrier's failure type distinct from the typed `EffFault.fail e`; out-of-model failures (`JsFault.model`) are a third channel of the underlying `JsResult`. Neither is catchable by any §4 combinator; both propagate through every combinator. State that a defect carries the untyped thrown value (`TslValue`).
2. **`Effect.sync` (§4).** State that in the Lean model `f : R → A` receives the services record, and that the translator lowers the JS thunk `() => e` to `fun r => e` (reads of ports inside the thunk become field reads of `r`), with `f` total (effects inside refuse).
3. **`Effect.catchTag` (§4).** Define the Lean form: `catchTag (sel : E → Option T) handler ea`, where `sel` is the tag projection of the mapped error union (returns the tagged variant's payload). The result keeps `E` (wider than JS's `Exclude<E, tag>`; sound). The translator builds `sel` from the union's discriminant.
4. **Free result error type (§4).** `orElse`, `either`, `option` are typed `EffM R E' _` for a free `E'` (JS: `orElse` changes `E`; `either`/`option` have `E = never`, i.e. `E' = Empty` at the emitted signature). State it.
5. **`Either` naming (§4).** `Either.left/right` is defined as `TsLean.Lib.Effect.Either`; Effect 4's own name for this value is `Result`. Pin the TS-side name the type map recognizes and the Lean-side name.
6. **`Effect.fail` / defects (§4).** Note that no §4 row introduces a defect; `die` and `outOfModel` are library-internal (tests, proofs, out-of-model classification), not surface rows.
7. **`Effect.all` over a tuple (§7).** Add one sentence: it lowers to `flatMapM` chains and has no combinator row.

## Acceptance criteria

- [x] EL-COMP-011 says the same as `TsLean.Lib.Effect` for each of items 1–7 — read against `lean/TsLean/Lib/Effect.lean`
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs && node spec/scripts/check-dod-table.mjs` → exit 0
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Do not change the model to fit the spec here; if the wording and the model disagree on a semantic point, record it and open a task against the model.
- `typescript` fences in spec docs are compiled with `--noResolve`; use `ts` or `lean` fences for Effect snippets.

## Out of scope

- Any change to `lean/TsLean/Lib/Effect.lean` (T-P5-03a), the translator (T-P5-03b).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-29T19:45Z · omp-adapters · claimed → review
- Did: EL-COMP-011 revision 1.1 (CCR-EL-154; `spec/README.md` revision 1.154 with the CCR entry; the 011 Change History cites it). Items 1–7 of the Instructions, each checked against `lean/TsLean/Lib/Effect.lean` and, where it is a runtime claim, against `effect@4.0.0-rc.117` under Node:
  1. §2: three failure channels — typed `EffFault.fail e`, defect `EffFault.die (defect : TslValue)`, out-of-model `JsFault.model` (third channel of the `JsResult`, not an `EffFault` constructor); the last two uncatchable and propagated by every combinator; a JS exception inside an `Effect.gen` body or any row's callback is a defect and MUST NOT be routed to `fail`; interruption not modelled and unreachable (every source refuses; the runtime's `catch`/`result`/`option` do not capture it either).
  2. §4 `sync`: model `f : R → A` receives the record; the JS thunk lowers to `sync (fun _ => e)`; body must be pure and total, else refused.
  3. §4 `catchTag`: exact Lean signature, `sel : E → Option T` from the `_tag` discriminant (runtime matches `_tag` only), keeps `E`; handler error type must be `never` or a sub-union of `E` and its success type `A`; array-of-tags and 4th argument refuse.
  4. §4 free result error type `E'` for `catchFail`/`orElse`/`either`/`option`; `Empty` at an emitted signature for `result`/`option`.
  5. §4 names: `Effect.orElse` and `Effect.either` are NOT exports of rc.117 (`typeof Effect.orElse === "undefined"`), so the rows are spelled `Effect.catch` (orElse = constant handler) and `Effect.result`; `Result.Result` (`pkg:effect/Result#Result`, variants `Success{success}`/`Failure{failure}`) ↦ `TsLean.Lib.Effect.Either` (`Failure`→`left`, `Success`→`right`); `Option.Option` ↦ `Option`.
  6. §4 library-internal constructors: `die`/`outOfModel`/`service`/`ofJs`; `Effect.die`/`Effect.orDie` refuse.
  7. §7 `Effect.all` over a tuple: left-to-right `flatMapM` chain, first failure short-circuits (runtime: `all([fail "first", fail "second"])` fails `"first"`), no row.
- Additions beyond the seven (same substance, needed so T-P5-02/03b target one surface; recorded as deviations): the §4 JS column now gives the pinned data-first argument order (the rev-1.0 row `Effect.flatMap(f, ea)` was the Lean order; the runtime's data-first form is `Effect.flatMap(ea, f)`), and data-last/`pipe` forms refuse in v0; a "composition widens the channels" paragraph (E embedding by union injection through `catchFail`, R embedding by record projection); §2 closed effects are emitted as `EffM Unit E A` (rev 1.0 said "η-collapsed", the model keeps the record argument — `closed_eq`); `R = never` emits `Unit`. The task text's parenthetical for item 2 ("reads of ports inside the thunk become field reads of r") was not adopted: a JS thunk cannot read the context; the record argument is unused in every translated `sync`.
- Acceptance:
  - model agreement: a scratch Lean file stating each clause as `example`/`#check` against `TsLean.Lib.Effect` (carrier, constructor signatures, every §4 row's term incl. `orElse = catchFail fst (fun _ => snd)` by `rfl`, `either`/`option` at `E' = Empty`, `catchTag` signature, the `*_die`/`*_outOfModel` propagation lemmas, the widening terms, the `flatMapM` short-circuit for `Effect.all`) — `lake env lean SpecCheck.lean` → exit 0 (one unused-variable lint warning in the scratch file).
  - runtime agreement: Node probe on `effect@4.0.0-rc.117` (scratch): succeed/fail/die exits; `sync`/`gen`/`map`/`flatMap`/`catchTag`-handler throws → `Die`; `catch` of `die` → `Die`; `catchTag` hit/miss/over a plain `{_tag}` object/over a defect; `result`/`option` success, failure, defect; `Effect.interrupt` → `Interrupt`, not captured by `result`/`catch`; `all` tuple success and first-failure; `Result`/`Option` runtime field names — all as the spec states.
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs && node spec/scripts/check-dod-table.mjs` → exit 0 (5 registries; 176 links; 150 registered/150 cited; 33 rows/20 modules).
  - `pnpm check` → exit 0 (2m48s, load ~5).
  - `node scripts/check-plan.mjs` → exit 0 (212 tasks; one warning: append-only `spec/README.md` overlap with T-P3-08).
  - `git diff --stat main...HEAD` → only the task file, `spec/README.md`, `spec/components/011-effect-adapter.md`.
- Evidence: this entry (the probe and the Lean check file are scratch, not committed: the task touches only spec files).
- Open: none. No model change was needed (no semantic disagreement between the model and the revised text). Next: T-P5-02 targets rev 1.1 (it is stacked on this branch for the 011 §9/§10 edits it makes).

### 2026-09-29T21:15Z · omp-reviewer · review → done
- Rebased onto main 1f75ab5 (after T-P3-08 and T-P4-02). One conflict, the `spec/README.md` Change History cell: 1.154 and 1.155 were taken by CCR-EL-152 (T-P3-08) and CCR-EL-153 (T-P4-02), so this task's entry is renumbered **1.156** (CCR-EL-154 unchanged), both entries kept in merge order. CCR numbers: 154 is this task, 155 is reserved by T-PS-10 (SMT lane, `ccr: CCR-EL-155` on main and on its branch), 156 is T-P5-02; no collision on main or on any `tsl/*` branch.
- Model agreement re-run independently: a reviewer scratch file (`Rev01bSpecCheck.lean`, not committed) states each clause against `TsLean.Lib.Effect` — `EffM` by `rfl`, the `EffFault` constructors, `outOfModel` as `JsFault.model`, every §4 row's Lean term (`succeed`/`throwEffect`/`fail`/`sync` by `rfl`, `orElse = catchFail fst (fun _ => snd)` by `rfl`, `catchTag`'s exact signature, `catchFail`/`either`/`option` at a free `E'` and at `Empty`), the cited lemmas (`fail_ne_die`, `run_throwEffect_ne_die`, `closed_eq`, `sync_eq_bind_service`, every `*_die`/`*_outOfModel`, `mapM_throwEffect`/`flatMapM_throwEffect`, `*_no_typed_failure`), the two widening terms, and the `Effect.all` first-failure short-circuit — `lake env lean Rev01bSpecCheck.lean` → exit 0.
- Runtime claims re-run under Node on the pinned `effect@4.0.0-rc.117` (package.json pin): `typeof Effect.orElse` / `typeof Effect.either` → `undefined` (`catch`/`result`/`option` are functions); `catchTag` matches `_tag` only (a plain `{_tag:"A"}` object is caught; an `A` instance whose `_tag` is redefined to `"Z"` is not; a `die` of an `A` is not); a throw inside `gen`/`sync`/`map`/a `catchTag` handler → `Die`; `catch`/`result`/`option` of `die` → `Die`, of `interrupt` → `Interrupt` (never captured); `all([fail "first", fail "second"])` → `Fail "first"`; `Result` own fields `success`/`failure`, `Option.Some` field `value` (the JSON `value` of a Success is `toJSON`, not a field).
- Deviation "closed effects are `EffM Unit E A`, not η-collapsed": agrees with the merged T-P5-03a model (`EffM` is a `ReaderT`, `closed_eq` is stated at `EffM Unit E A`; nothing in the model or its tests η-collapses), so the rev-1.0 wording was the error. Accepted.
- Reviewer amendment (d5eae91): §4 said every row's propagation is "the model's `*_die` and `*_outOfModel` lemmas", but `mapM` has no `_outOfModel` lemma; the text now says it holds by `rfl` (checked in the scratch file).
- Finding (low, not this task's scope — its Out of scope excludes the model): the docstrings of `lean/TsLean/Lib/Effect.lean` still carry the rev-1.0 JavaScript spellings (`Effect.flatMap(f, ea)`, `Effect.orElse(fst, snd)`, `Effect.either(ea)`, `Effect.catchTag(tag, handler, ea)`); CONVENTIONS §3 makes the docstring's JS counterpart normative. Folded into T-P5-03b (its touches gain `lean/TsLean/Lib/Effect.lean`, docstrings only).
- Gates (worktree, rebased): `pnpm check` → exit 0 (226 s, load 12–46; a first run failed only because the worktree's `node_modules` predated T-P4-02's `fast-check`, fixed by `pnpm install --offline --frozen-lockfile`); `pnpm tsc -p packages/tsconfig.json` → 0; `gen-tsir-goldens --check` (48) and `gen-corpus-lean --check` (128) byte-identical, twice; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests tsl-oracle` → success (226 jobs); `check-lean-axioms` TsLean 1285 / TsLeanCorpus 1772 / TsLeanCorpus.Oracle 423 / TsLeanProofs 833 declarations, clean; `check-registries`/`check-links`/`check-ccr` (152 registered/152 cited)/`check-dod-table` (34 rows) → 0; `check-plan` → 216 tasks valid (warnings: other lanes' overlaps only).

