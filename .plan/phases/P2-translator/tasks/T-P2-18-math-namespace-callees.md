---
id: T-P2-18
title: "Front-end: resolve Math.max / Math.min member calls (unblocks security-label join/meet and their proofs)"
phase: P2
lane: front
status: in-progress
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
  - "proof/TsLeanProofs/SecurityLabel.lean"
  - ".plan/reports/P2-proof-port/T-P2-18.md"
  - ".plan/reports/P2-corpus-frontier.md"
  - "lean/TsLean/Tests/MathCallee.lean"
  - "lean/TsLean/Tests.lean"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P2-18 — Resolve `Math.max` / `Math.min` so `join` / `meet` are extracted, then prove them

## Goal

`apps/security-label.ts#join` and `#meet` are no longer refused (TSL-E213), appear in `lean/TsLeanCorpus/Apps/SecurityLabel.lean`, and the legacy INV-PILOT-004 theorems `join_dominates_left`, `join_dominates_right` (and the membership fact `mem_dedupStrings` for the `new Set` dedup they rely on) are proved over the emitted definitions in `proof/TsLeanProofs/SecurityLabel.lean`.

## Why

Evidence (T-P2-11b): `fixtures/golden/tsir/manifest.json` refuses both declarations with TSL-E213; the diagnostic is `identifier Math does not resolve to a local or a collected declaration` (spans `apps/security-label.ts` 55:10 and 62:12, the `Math.max(...)` / `Math.min(...)` callees). The registry (`packages/front/src/registry/es.ts`) already has `Math.min`/`Math.max` model entries and `lean/TsLean/Math.lean` has the `max`/`min` facade, so the gap is the callee lowering: a member call on the global `Math` namespace object reaches the plain identifier path in `lower/expr.ts` (`LIB_CONSTS` lookup, then TSL-E213) instead of the library-model lookup. `join` is the central INV-PILOT-004 statement (ADR-QD-029 under-classification), so it is the one theorem of that module that T-P2-11b could not port.

## Read first

- `packages/front/src/lower/expr.ts` (identifier and callee resolution, ~lines 195-215 and ~395)
- `packages/front/src/registry/es.ts` (the `Math` entries), `lean/TsLean/Math.lean`, `lean/TsLean/Num.lean` (`JsNum.max`/`min`)
- `.plan/reports/P2-proof-port/T-P2-11b.md`, `proof/TsLeanProofs/SecurityLabel.lean` (the `EverySpec`/`SetHasSpec` assumptions and `covers_of_subset`, reusable)
- legacy proof `proof/Proof/SecurityLabel.lean` (`join_dominates_left/right`, `mem_dedupStrings`)

## Deliverables

- front-end change so `Math.max(a, b)` / `Math.min(a, b)` lower as library calls (not TSL-E213), with a unit test
- regenerated TSIR goldens and corpus (`node scripts/gen-tsir-goldens.mjs`, `node scripts/gen-corpus-lean.mjs`); `join`/`meet` present, module still builds
- proofs of `join_dominates_left/right` over the emitted `join` (spread of two arrays inside `new Set`, `Math.max` on levels; note `[...new Set(..)]` and `.filter` may need new externals: state them as named hypotheses like `EverySpec`, never silently) and the `.plan/reports/P2-proof-port/T-P2-18.md` report

## Instructions

1. Reproduce: `node --experimental-strip-types -e "..."` extractProgram over `fixtures`, list diagnostics for `security-label.ts`.
2. Fix the callee path; add a test with a `Math.max` member call; check no other fixture changes outcome unexpectedly (golden diff review).
3. Regenerate goldens and the corpus; `lake build TsLeanCorpus`.
4. Prove the join theorems. The legacy `join` level is `Math.max`: the statement needs the levels to be integral `JsNum.int` (NaN/frac level makes `labelDominates` false or a model failure; see `labelDominates_nan_level`), a precondition the report must mark ASSUMED with a witness.

## Acceptance criteria

- [ ] `join` and `meet` absent from `refused` in `fixtures/golden/tsir/manifest.json`
- [ ] `~/.elan/bin/lake build TsLeanCorpus TsLeanProofs` exits 0; `node scripts/check-lean-axioms.mjs TsLeanProofs` exits 0
- [ ] `join_dominates_left`, `join_dominates_right` stated over the emitted `join`
- [ ] `pnpm check` exits 0

## Pitfalls

- Shape types are coarser than TS; do not rely on `Record_SecurityLabel`'s Lean type for anything but its two fields.
- Don't drop the integral-level precondition to get the theorem through.

## Out of scope

- Other `Math.*` functions beyond what the corpus uses; trigonometric/log functions stay refused (EL-COMP-006 §7).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
