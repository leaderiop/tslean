---
id: T-P2-18
title: "Front-end: resolve Math.max / Math.min member calls (unblocks security-label join/meet and their proofs)"
phase: P2
lane: front
status: review
owner: omp-front-18
claimed_at: 2026-09-29T08:29Z
size: M
priority: normal
depends_on: [T-P2-11b]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/registry/es.ts"
  - "packages/front/test/**"
  - "packages/translate/src/**"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - ".plan/reports/P2-corpus-frontier.md"
  - "lean/TsLean/Tests/MathCallee.lean"
  - "lean/TsLean/Tests.lean"
  - "packages/translate/test/**"
  - "packages/translate/test/sourcemap.test.ts"
  - ".plan/phases/P2-translator/tasks/T-P2-20-math-remaining-members.md"
  - ".plan/phases/P2-translator/tasks/T-P2-21-proof-port-security-label-join.md"
  - ".plan/phases/P2-translator/tasks/T-P2-EXIT-p2-exit.md"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P2-18 — Resolve `Math.max` / `Math.min` so `join` / `meet` are extracted, then prove them

## Goal

`apps/security-label.ts#join` and `#meet` are no longer refused (TSL-E213), appear in `lean/TsLeanCorpus/Apps/SecurityLabel.lean` and build.

> **Reviewer amendment (omp-reviewer, 2026-09-29, PROTOCOL §10):** the original goal also required proving `join_dominates_left`, `join_dominates_right` and `mem_dedupStrings`. The implementer delivered the front-end and translator change only (by instruction, disclosed in the handoff). The proofs are NOT part of this task any more: they are **T-P2-21** (translate lane, depends on this task, and **T-P2-EXIT depends on it**, so the theorems cannot silently drop out of the phase exit). Registering the remaining modelled members (`ceil/trunc/round/sign/pow`) is **T-P2-20**.

## Why

Evidence (T-P2-11b): `fixtures/golden/tsir/manifest.json` refuses both declarations with TSL-E213; the diagnostic is `identifier Math does not resolve to a local or a collected declaration` (spans `apps/security-label.ts` 55:10 and 62:12, the `Math.max(...)` / `Math.min(...)` callees). The registry (`packages/front/src/registry/es.ts`) already has `Math.min`/`Math.max` model entries and `lean/TsLean/Math.lean` has the `max`/`min` facade, so the gap is the callee lowering: a member call on the global `Math` namespace object reaches the plain identifier path in `lower/expr.ts` (`LIB_CONSTS` lookup, then TSL-E213) instead of the library-model lookup. `join` is the central INV-PILOT-004 statement (ADR-QD-029 under-classification), so it is the one theorem of that module that T-P2-11b could not port.

## Read first

- `packages/front/src/lower/expr.ts` (identifier and callee resolution, ~lines 195-215 and ~395)
- `packages/front/src/registry/es.ts` (the `Math` entries), `lean/TsLean/Math.lean`, `lean/TsLean/Num.lean` (`JsNum.max`/`min`)
- `.plan/reports/P2-proof-port/T-P2-11b.md`, `proof/TsLeanProofs/SecurityLabel.lean` (the `EverySpec`/`SetHasSpec` assumptions and `covers_of_subset`, reusable)
- legacy proof `proof/Proof/SecurityLabel.lean` (`join_dominates_left/right`, `mem_dedupStrings`)

## Deliverables

- front-end change so `Math.max(a, b)` / `Math.min(a, b)` (and `floor`, `abs`) lower as library calls (not TSL-E213), with unit tests
- translator rows onto `TsLean.Math.*` (`max`/`min` over the argument list) and 18 Lean `#guard`s pinned to Node semantics
- regenerated TSIR goldens and corpus; `join`/`meet` present, module still builds
- (moved to T-P2-21: the proofs and `.plan/reports/P2-proof-port/T-P2-21.md`)

## Instructions

1. Reproduce: `node --experimental-strip-types -e "..."` extractProgram over `fixtures`, list diagnostics for `security-label.ts`.
2. Fix the callee path; add a test with a `Math.max` member call; check no other fixture changes outcome unexpectedly (golden diff review).
3. Regenerate goldens and the corpus; `lake build TsLeanCorpus`.
4. Prove the join theorems. The legacy `join` level is `Math.max`: the statement needs the levels to be integral `JsNum.int` (NaN/frac level makes `labelDominates` false or a model failure; see `labelDominates_nan_level`), a precondition the report must mark ASSUMED with a witness.

## Acceptance criteria

Amended by the reviewer (see the Goal amendment); the proof criteria moved to T-P2-21.

- [x] `join` and `meet` absent from `refused` in `fixtures/golden/tsir/manifest.json`
- [x] `~/.elan/bin/lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests` exits 0; `node scripts/check-lean-axioms.mjs TsLean TsLeanCorpus TsLeanProofs` exit 0
- [x] a user-namespace member call stays TSL-E213, `Math.max(...xs)` is refused TSL-E214 (tests)
- [x] `pnpm check` exits 0

## Pitfalls

- Shape types are coarser than TS; do not rely on `Record_SecurityLabel`'s Lean type for anything but its two fields.
- Don't drop the integral-level precondition to get the theorem through.

## Out of scope

- Other `Math.*` functions beyond what the corpus uses; trigonometric/log functions stay refused (EL-COMP-006 §7).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29T11:00Z · omp-front-18 · in-progress → review
- Did: root cause was in `lowerCall` (`lower/expr.ts`): a registry hit on a STATIC library member (`lib:es/Math#max`, origin without `#prototype.`) lowered the callee object `Math` as a receiver expression, which refused with TSL-E213. Static lib members now have `receiver: null`. User namespaces are untouched (their origin is `local`; `callee-identity.test.ts` still pins the `NsA.f(x)` TSL-E213 refusal). Translator: `LIB_CALL_TABLE` rows for `Math#max/min/floor/abs` onto `TsLean.Math.*`; `max`/`min` receive the argument LIST (`TsLean.Math.max [a, b]`, variadic in JS). `join`/`meet` are now in the SecurityLabel golden and build.
- Math members with no registry entry / not used by the corpus (`ceil`, `trunc`, `round`, `sign`, `pow`, others) are unchanged: still `extCall` (opaque external), not guessed. Facade models exist for ceil/trunc/round/sign/pow; registering them is a one-line follow-up each.
- Other TSL-E213 refusals (6 more, total 8): `class-service-port#lookupName`, `payment-port#checkout`, `service-port#activate`, `signature-history#SignatureHistoryNone`, `#signatureHistoryFromSignatures`, `#signatureCount`. Not Math: Effect `Context.Service` classes / service tags (`Directory.findUser`, `yield* Gateway`, `yield* Database`, `SignatureHistory` as a value). They belong to the Effect adapter work (T-P5), left refused.
- Acceptance: `join`/`meet` absent from `refused` (manifest refused 103 -> 101, functions 68 -> 70); 47/47 `lake build TsLeanCorpus.Apps.<M>`; `lake build TsLeanCorpus` ok; `check-lean-axioms TsLeanCorpus` 50 files, 1040 declarations, clean; `lake build TsLean.Tests` ok (new `lean/TsLean/Tests/MathCallee.lean`: 18 `#guard`s, no-args, NaN anywhere, folded zero, infinities, frac failure); generators `--check` twice byte-identical; `pnpm check` exit 0 (third run; runs 1 and 2 failed only on 5000 ms test timeouts at load 90-130, each passed alone; run 1 also had the sourcemap totals, updated).
- NOT done here by instruction: the proofs (`join_dominates_left/right`, `mem_dedupStrings`) belong to a proof-port task; the acceptance rows about them and `TsLeanProofs` are not claimed by this branch.
- Open: `join` is now statable: `join a b = do let m <- Math.max [a.level, b.level]; pure {level := m, compartments := <filterMap over JsSet.values (JsSet.ofValues (map .str (a.compartments ++ b.compartments)))>}`, no external. `join_dominates_left/right` need `LevelGe`/integral levels plus `EverySpec`/`SetHasSpec`; `mem_dedup` becomes a fact about `JsSet.values (ofValues ..)` membership (`has_ofValues_str` exists). `meet` additionally uses the opaque `ext_es_ReadonlyArray_prototype_filter_52a44e9a`.
