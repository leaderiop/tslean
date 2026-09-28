---
id: T-P2-09
title: "Corpus Lean generation: `TsLeanCorpus` library and golden gate"
phase: P2
lane: translate
status: claimed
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
