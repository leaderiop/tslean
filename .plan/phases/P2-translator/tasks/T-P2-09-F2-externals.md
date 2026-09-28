---
id: T-P2-09-F2
title: "Corpus externals: declarations for the unmodelled library callees"
phase: P2
lane: translate
status: in-progress
owner: omp-lean-p1-04
claimed_at: 2026-09-28T18:05:13Z
size: S
priority: critical-path
depends_on: [T-P2-09]
human_gate: null
touches:
  - "lean/TsLeanCorpus/External.lean"
  - "scripts/gen-corpus-lean.mjs"
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/funs.test.ts"
kpis: [TSL-S6]
adrs: [ADR-EL-013]
evidence: []
---

# T-P2-09-F2 — Corpus externals: declarations for the unmodelled library callees

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** critical-path
> **Depends on:** [T-P2-09](T-P2-09-corpus-lean.md)
> **Unblocks:** the corpus modules whose functions call unmodelled library operations (label-lattice, ledger-service, combining-algorithms, evaluator-kernels, field-path-*, group-by-head).

## Goal

The corpus's `libCall`s to unmodelled library operations (e.g. `es/Array#prototype.find`) emit calls to `TsLeanCorpus.External.*`, but no declarations exist. Land a generated `lean/TsLeanCorpus/External.lean` — one `opaque` declaration per external (never `axiom`; the axiom gate stays clean) typed by the same Lean type mapping — and align the emitter's libCall branch to those names.

## Instructions

1. Collect the externals from the TSIR goldens' per-module `externals` arrays.
2. `--check` covers External.lean like every corpus file.

## Acceptance criteria

- [ ] `node scripts/gen-corpus-lean.mjs --check` exits 0 (External.lean included)
- [ ] `lake build TsLeanCorpus` is green for N modules; N and the residual failure classes recorded in the frontier report
- [ ] `node scripts/check-lean-axioms.mjs TsLeanCorpus` exits 0
- [ ] `pnpm check` exits 0 on the branch

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
