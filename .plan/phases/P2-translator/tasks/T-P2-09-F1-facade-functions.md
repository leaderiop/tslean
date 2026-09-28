---
id: T-P2-09-F1
title: "F1 facade functions: Logic.nullish, Record.update, List.ofArray, JsString.ofUtf16, Inhabited TslValue"
phase: P2
lane: translate
status: claimed
owner: omp-proc-m0-06
claimed_at: 2026-09-28T14:35:00Z
size: M
priority: critical-path
depends_on: [T-P2-09]
human_gate: null
touches:
  - "lean/TsLean/Logic.lean"
  - "lean/TsLean/List.lean"
  - "lean/TsLean/String.lean"
  - "lean/TsLean/Object.lean"
  - "lean/TsLean/Value.lean"
  - "lean/TsLean.lean"
kpis: [TSL-S5]
adrs: [ADR-EL-013]
evidence: []
---

# T-P2-09-F1 — Facade functions the corpus references

> **Status:** `claimed` · **Size:** M · **Lane:** translate · **Priority:** high
> **Depends on:** [T-P2-09](T-P2-09-corpus-lean.md)
> **Unblocks:** the corpus modules blocked only on these functions

## Goal

Land the missing facade functions the generated corpus references, with real implementations: `Logic.nullish` (nullish-coalescing over Option), `Record.update` (record update), `List.ofArray` (array-literal list), `JsString.ofUtf16` (source text → the UTF-16-unit JsString), and the `Inhabited TslValue` instance the corpus `Thrown_*` derivations need. Seam with P106: the emitter/corpus regeneration and the `TsLean.Value`→`TslValue` naming are P106's slice; this task adds the FUNCTIONS.

## Why

`lake build TsLeanCorpus` fails on 116 unknown-identifier references; these functions unblock the modules whose only failures are these references.

## Read first

- `lean/TsLean/String.lean` (the JsString model)
- `lean/TsLeanCorpus/Apps/` (the reference sites)

## Deliverables

- `lean/TsLean/Logic.lean` (nullish), `lean/TsLean/List.lean` (ofArray), `JsString.ofUtf16`, `Record.update`, `Inhabited TslValue`; re-exported through `TsLean.lean`

## Acceptance criteria

- [ ] the new functions typecheck and are re-exported from `TsLean.lean`
- [ ] `~/.elan/bin/lake build TsLean` exits 0
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Out of scope

- The emitter/corpus regeneration (P106's slice); the externals library (F2); the param-separator fix (F3)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
