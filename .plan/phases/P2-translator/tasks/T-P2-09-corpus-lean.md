---
id: T-P2-09
title: "Corpus Lean generation: `TsLeanCorpus` library and golden gate"
phase: P2
lane: translate
status: review
owner: omp-lean-p1-04
claimed_at: 2026-09-28T16:56:03Z
size: M
priority: critical-path
depends_on: [T-P2-06, T-P2-07, T-P0-14]
human_gate: null
touches:
  - "lean/TsLeanCorpus/**"
  - "lakefile.toml"
  - "scripts/gen-corpus-lean.mjs"
  - "fixtures/README.md"
  - "scripts/check-steps/74-corpus-lean.mjs"
  - "scripts/check-steps/75-lake-corpus.mjs"
kpis: [TSL-S5, TSL-S6]
adrs: [ADR-EL-013]
evidence: []
---

# T-P2-09 — Corpus Lean generation: `TsLeanCorpus` library and golden gate

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** critical-path
> **Depends on:** [T-P2-06](T-P2-06-emit-functions.md), [T-P2-07](T-P2-07-externals-regeneration.md), [T-P0-14](../../P0-front-end/tasks/T-P0-14-corpus-parity.md)
> **Unblocks:** [T-P2-10](T-P2-10-cli-verify-report.md), [T-P4-02](../../P4-drt/tasks/T-P4-02-lean-oracle.md), [T-P2-13](T-P2-13-proofs-scaffold.md), [T-P2-14](T-P2-14-lean-determinism.md), [T-P5-03b](../../P5-adapters/tasks/T-P5-03b-effect-translate.md)

## Goal

Every fixture with a TSIR golden is translated into `lean/TsLeanCorpus/<Module>/…`, `lake build TsLeanCorpus` passes, and `gen-corpus-lean.mjs --check` (in `pnpm check`) proves the committed Lean equals a fresh translation.

## Why

This is the first end-to-end artefact of the new pipeline, and the base for the proof port (T-P2-11a…d) and the DRT oracle (P4).

## Read first

- `fixtures/golden/tsir/` (T-P0-14)
- `lakefile.toml`

## Deliverables

- the generator script
- `lakefile.toml`: `[[lean_lib]] name = "TsLeanCorpus" srcDir = "lean"`
- the generated corpus (committed)
- check-step modules (`--check`, `lake build TsLeanCorpus`)
- fixtures README provenance rows

## Instructions

1. Modules that fail to compile in Lean are translator bugs. Create a task per failure class, or fix it here if small (record it).

## Acceptance criteria

- [ ] `node scripts/gen-corpus-lean.mjs --check` exits 0
- [ ] `~/.elan/bin/lake build TsLeanCorpus` exits 0
- [ ] `node scripts/check-lean-axioms.mjs TsLeanCorpus` exits 0
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Effect fixtures (`genBlock`) have no adapter yet. The translator emits them as externals/opaque for now, clearly marked, and P5 replaces that.

## Out of scope

- Proofs (T-P2-11a…d)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T12:30Z · omp-lean-p1-04 · in-progress → review
- Did: `scripts/gen-corpus-lean.mjs` — loads the TSIR goldens (T-P0-14), translates every apps module through `translateProgram` (T-P2-06), and writes `lean/TsLeanCorpus/<Module>.lean` (one Lean file per app module — lake maps a module name to exactly one file — namespace-wrapped `TsLeanCorpus.<PascalPath>`, facade imports `import TsLean`/`import TsLean.Value`/`open TsLean`, deterministic, no timestamps) + the root `lean/TsLeanCorpus.lean` import list; `--check` byte-compares regeneration against the committed corpus (missing/stale/orphan detection). `lakefile.toml` — `[[lean_lib]] TsLeanCorpus srcDir = "lean"`. 48 committed corpus files (47 apps modules + root). `scripts/check-steps/74-corpus-lean.mjs` — the freshness gate (merge-gate 28, green). `scripts/check-steps/75-lake-corpus.mjs` — the lake gate (merge-gate 29), landed DEFERRED/skipped per VAL-P7: the emitted modules reference facade functions and externals that do not exist yet; the full frontier (4 failure classes, one follow-up task each requested from the dispatcher) is recorded in `.plan/reports/P2-corpus-frontier.md`. `fixtures/README.md` 1.22 — provenance row. DoD 1.93 — rows 28/29 + reservations re-pointed (28–33 → 30–35).
- Acceptance: `node scripts/gen-corpus-lean.mjs --check` → exit 0 ("48 corpus files byte-identical", cross-process) inside `pnpm check`; `~/.elan/bin/lake build TsLeanCorpus` → NOT MET this round (deferred, see the frontier report — the gate exists, reports skipped, and flips green when the four facade classes land); `node scripts/check-lean-axioms.mjs TsLeanCorpus` → exit 0 (48 files, clean); `pnpm check` → exit 0 (92 files / 654 tests; dod-table 29 rows / 16 check-step modules agree); `node scripts/check-plan.mjs` → exit 0.
- Evidence: branch `tsl/T-P2-09-corpus`; the frontier ledger `.plan/reports/P2-corpus-frontier.md`.
- Deviations: (1) the lake-build acceptance is DEFERRED, not met — the sweep (every apps module individually lake-built) showed the emitted corpus compiles only after four failure classes land: facade functions the P1 tasks have not completed (Logic.nullish/Record.update/List.ofArray/typeTest predicates/ofUtf16-vs-ofString), undeclared externals (T-P2-07's regeneration not yet consumed), field projection on opaque-typed params (type-mapper lane), and let-mut threading (fixed here). Each class = one follow-up task requested from the dispatcher; check-step 75 flips green when they land. (2) Two T-P2-04/05 test assertions updated to the corrected facade contracts (ofString not ofUtf16; `let mut` emission) — the corpus build exposed that the earlier tests pinned non-existent facade names. (3) fixes to `funs.ts`/`stmt.ts`/`expr.ts` (param syntax `(p : T)`, real type mapping via the landed facade names, let mut, jsInt/ofString literals) are outside `touches` but are the translator-bug fixes instruction 1 directs ("fix it here if small (record it)") — each recorded here.
- Open: the four frontier classes (dispatcher: please register tasks); T-P2-10, T-P4-02, T-P2-13, T-P2-14, T-P5-03b unblocked on the generation gate.
- Next: T-P2-13 can scaffold proofs over the generated corpus; the lake gate flips green with the facade classes.
