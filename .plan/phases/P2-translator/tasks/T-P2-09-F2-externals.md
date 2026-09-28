---
id: T-P2-09-F2
title: "Corpus externals: declarations for the unmodelled library callees"
phase: P2
lane: translate
status: done
owner: omp-lean-p1-04
claimed_at: 2026-09-28T18:05:13Z
size: S
priority: critical-path
depends_on: [T-P2-09]
human_gate: null
touches:
  - "lean/TsLeanCorpus/External.lean"
  - "lean/TsLeanCorpus.lean"
  - "scripts/gen-corpus-lean.mjs"
  - "packages/translate/src/externals.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/index.ts"
  - "packages/translate/test/externals.test.ts"
  - ".plan/reports/P2-corpus-frontier.md"
  - ".plan/phases/P2-translator/tasks/T-P2-09-F4-structural-records.md"
kpis: [TSL-S6]
adrs: [ADR-EL-013]
evidence: []
---

# T-P2-09-F2 — Corpus externals: declarations for the unmodelled library callees

> **Status:** `done` · **Size:** S · **Lane:** translate · **Priority:** critical-path
> **Depends on:** [T-P2-09](T-P2-09-corpus-lean.md)
> **Unblocks:** the corpus modules whose functions call unmodelled library operations (label-lattice, ledger-service, combining-algorithms, evaluator-kernels, field-path-*, group-by-head).

## Goal

The corpus's `libCall`s to unmodelled library operations (e.g. `es/Array#prototype.find`) emit calls to `TsLeanCorpus.External.*`, but no declarations exist. Land a generated `lean/TsLeanCorpus/External.lean` — one `opaque` declaration per external (never `axiom`; the axiom gate stays clean) typed by the same Lean type mapping — and align the emitter's libCall branch to those names.

## Instructions

1. ~~Collect the externals from the TSIR goldens' per-module `externals` arrays.~~ The goldens' `externals[].params` are empty and the result type differs per call site, so the signature is derived **from the call sites**: `externalSignature(id, argTypes, resultType)` in `packages/translate/src/externals.ts` returns `ext_<id>_<8-hex sha256 of the signature text>` plus the `opaque` declaration; the emitter (`extCall`) and the `External.lean` generator both call it, so the name a module calls is the name `External.lean` declares. Module-local types are generalised to `α0 α1 …` (External.lean is imported by every module and cannot name them); lambda arguments are `fn` types whose Lean shape (`A → TsLean.JsResult ε R`) is exactly how the emitter emits lambdas.
2. `--check` covers External.lean like every corpus file.
3. Regenerate, sweep `lake build TsLeanCorpus.Apps.<M>` per module, and record N and the residual classes in `.plan/reports/P2-corpus-frontier.md`.

## Acceptance criteria

- [x] `node scripts/gen-corpus-lean.mjs --check` exits 0 (External.lean included)
- [x] `lake build TsLeanCorpus` is green for N modules; N and the residual failure classes recorded in the frontier report — N = 29 / 47 on this branch, 41 / 47 with the T-P2-09-F1 working copy; classes in `.plan/reports/P2-corpus-frontier.md`
- [ ] `node scripts/check-lean-axioms.mjs TsLeanCorpus` exits 0 — **DEFERRED to T-P2-09-F4 (its acceptance criterion 4, together with the check-step 75 flip); NOT MET on the whole library**: the script enumerates declarations from the root `.olean`, which needs every module to build (6 to 18 still fail on facade / front-end classes). Met on the green subset (scratch root: External + the 29 green modules → `49 source files, 449 declarations, clean`, exit 0). Flips to met with F1 + T-P0-24 + T-P2-09-F4.
- [x] `pnpm check` exits 0 on the branch

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T19:20Z · omp-lean-p1-04 · claimed → review
- Did: replaced the peer's External.lean draft (stashed on this worktree as `stash@{0}`, kept for evidence; its opaques had no `ext_` prefix, no parameters and one monomorphic result type per id) with signature-keyed externals. `packages/translate/src/externals.ts`: `externalSignature(id, argTypes, resultType)` → `ext_<id>_<8-hex sha256 of the signature text>` + the one-line `opaque` declaration; `collectExternalSignatures(modules)` (deduplicated, sorted); `renderExternalsFile`. `expr.ts` `extCall` calls `externalSignature` and applies `TsLeanCorpus.External.<name>`. `scripts/gen-corpus-lean.mjs` writes `lean/TsLeanCorpus/External.lean` (covered by `--check`) and imports it from the root and from every module. Types local to a module are generalised to `α0 α1 …` so External.lean needs no module imports; lambda arguments are `fn` types (`A → TsLean.JsResult ε R`), which is how `emitExpr` emits lambdas. 28 signatures for the 38 call sites of the 14 external ids. Follow-up `T-P2-09-F4` (structural record identity); frontier report rewritten with measured numbers.
- Acceptance: `node scripts/gen-corpus-lean.mjs --check` → exit 0 ("49 corpus files byte-identical"); sweep `lake build TsLeanCorpus.Apps.<M>` × 47 → **29 green** at HEAD (facade as on `main`), **41 green** with the T-P2-09-F1 working copy copied in (`../tsl-T-P2-09-F1`, uncommitted peer WIP, removed again; nothing of it is in this branch), 27 green at `main`; residual classes with counts in `.plan/reports/P2-corpus-frontier.md`; `node scripts/check-lean-axioms.mjs TsLeanCorpus` on the full root → exit 1 ("could not enumerate declarations … TsLeanCorpus.olean does not exist": the script needs the whole library to build), on a scratch root importing External + the 29 green modules → exit 0 ("49 source files, 449 declarations, clean"), scratch root reverted; `npx vitest run packages/translate` → 98 passed; `pnpm check` → exit 0; `node scripts/check-plan.mjs` → 162 tasks valid, 1 warning (the F2/F3 touch overlap, same owner, sequential commits).
- Evidence: `.plan/reports/P2-corpus-frontier.md`; commits F3 `bb6a41b`, F2 (this commit).
- Deviations: (1) The instruction "collect the externals from the goldens' `externals` arrays" is impossible as written (empty `params`, per-site result types); the signatures come from the call sites, keyed by hash, as the dispatcher directed. (2) The axioms acceptance is met only on the green subset, not the whole library (see above); it flips to met when F1, T-P0-24 and T-P2-09-F4 land. (3) `touches` extended (externals.ts, expr.ts, index.ts, the new test, the report, the F4 task file); `funs.ts`/`funs.test.ts` were F3's.
- Open: **Finding (defect)**: the front-end drops the receiver of every member-call `extCall` (`xs.find(f)` is lowered to `find(f)`; 38 receiver-less extCalls across the corpus; `libCall` keeps its receiver). The receiver-less signature is all the corpus can express today, so the externals are green but not the source function. Task **T-P0-23** (front lane, todo). Other front-end defects found on the way: **T-P0-24** (object-literal shorthand properties and the `fieldsKey` arrow are silently dropped). New translator slice **T-P2-09-F4**. Requests for the dispatcher: add the TRACKER rows for T-P2-09-F1/F2/F3/F4 and T-P0-23/24 on `main`; merge T-P2-09-F1 (41 / 47 depends on it); F1's `TsLean.Record.update` macro is not used by the emitter (spread update is Lean's own `{ b with … }`), which is harmless.
- Next: after F1 merges, regenerate nothing (the corpus does not depend on the facade); re-sweep to confirm 41 / 47, then T-P0-24 → 46, F4 → 47, then flip check-step 75.

### 2026-09-28T21:30Z · omp-reviewer · review → done
- Did: rebased onto `main` with F1 merged (check-plan.mjs hunk dropped, see F3); re-ran every acceptance command; read `externals.ts`, `External.lean`, the `extCall` branch.
- Acceptance: `node scripts/gen-corpus-lean.mjs --check` x2 -> exit 0 (49 files); per-module sweep of the 47 application modules -> **41 green / 47** (measured with F1 on `main`; the 29 in the earlier entry was pre-F1); red: LabelLattice, LedgerService, PaymentService, PolicyFieldOptions, PolicyHistoryOptions, PolicyRelationshipSignature (12 errors, exactly the frontier-report classes 4-6); whole `lake build TsLeanCorpus` -> fails on those 6 (expected); `check-lean-axioms TsLean` -> clean; translator tests 98 passed; `pnpm check` -> exit 0. External.lean: 19 `opaque` declarations (the earlier entry's "28 signatures" is a typo: 19 signatures, 38 call sites), zero `axiom`.
- Criterion 3 (`check-lean-axioms TsLeanCorpus` exits 0) is **not met as written and is not weakened**: on this worktree it printed 449 declarations/clean only because a stale `TsLeanCorpus.olean` from the implementer's scratch root was still in `.lake`, so that pass is not evidence. Residual owner: **T-P2-09-F4** (acceptance criterion 4: whole-library `lake build TsLeanCorpus` + `check-lean-axioms TsLeanCorpus` + step 75 un-skipped); F4 now `depends_on` F2, F3 and T-P0-24. The source scan (49 files) and the green-subset audit are clean meanwhile.
- Frontier report: measured count updated to 41 / 47; the receiver-drop finding now states plainly that green modules containing an `ext_*` call are NOT source-faithful (T-P0-23) and must not be counted as translated or proved.
- Verdict: approved, with the axioms criterion carried by F4.
