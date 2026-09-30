---
id: T-PS-16
title: "`smtName` is not injective: `l:x#2`, `l:x_2` and fresh `l:x` names can spell one SMT symbol"
phase: PS
lane: smt
status: claimed
owner: claude-impl-ps16
claimed_at: 2026-09-30T13:36:01Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/smt/src/encode.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/test/**"
kpis: [TSL-S8]
adrs: []
evidence: []
ccr: null
---

# T-PS-16 — Injective SMT names

> **Status:** `todo` · **Size:** S · **Lane:** smt · **Found by:** T-P0-58 (omp-front-58, 2026-09-30), auditing every consumer of `LocalId` spellings.

## Goal

`smtName` (`packages/smt/src/encode.ts`) maps `:` and `#` to `_`, and `fresh` appends `_<counter>`: a parameter `x_2_7` (`l_x_2_7`) and the 7th fresh constant of `l:x#2` (T-P0-58's numbered ids) or of `l:x_2` spell the same symbol. Z3 rejects the duplicate `declare-const` (loud, no wrong verdict), but the analyzer then reports nothing for the function. Make the mapping injective (escape `_` first, or quote every symbol `|…|`) and keep `reify.symbolForParam` in step.

## Acceptance criteria

- [ ] a test with a parameter and a local whose names collide under the current mapping: one declaration each, the query runs
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
