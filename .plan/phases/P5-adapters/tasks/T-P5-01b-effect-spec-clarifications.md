---
id: T-P5-01b
title: "Effect adapter spec clarifications from the Lean model"
phase: P5
lane: adapters
status: in-progress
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

> **Status:** `todo` · **Size:** S · **Lane:** adapters · **Priority:** normal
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

- [ ] EL-COMP-011 says the same as `TsLean.Lib.Effect` for each of items 1–7 — read against `lean/TsLean/Lib/Effect.lean`
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs && node spec/scripts/check-dod-table.mjs` → exit 0
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Do not change the model to fit the spec here; if the wording and the model disagree on a semantic point, record it and open a task against the model.
- `typescript` fences in spec docs are compiled with `--noResolve`; use `ts` or `lean` fences for Effect snippets.

## Out of scope

- Any change to `lean/TsLean/Lib/Effect.lean` (T-P5-03a), the translator (T-P5-03b).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
