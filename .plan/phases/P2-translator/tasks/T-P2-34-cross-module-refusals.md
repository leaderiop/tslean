---
id: T-P2-34
title: "Close translator refusals across modules (TSL-E507 for a user in another module) and count them in the census"
phase: P2
lane: translate
status: claimed
owner: claude-impl-ref01
claimed_at: 2026-10-04T02:58Z
size: S
priority: normal
depends_on: [T-P2-32]
human_gate: null
touches:
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/emit.ts"
  - "packages/translate/src/oracle.ts"
  - "scripts/gen-corpus-lean.mjs"
  - "packages/translate/test/**"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P2-34 — Cross-module translator refusals

> **Filed by:** T-P2-32 (omp-translate-32), 2026-09-29.

## Goal

A declaration that calls a function (or reads a constant) of ANOTHER module that the translator refused is refused `TSL-E507` itself, so the corpus Lean always elaborates and every refusal is reported with its code.

## Why

T-P2-32 closes `TSL-E507` over one module (`funs.ts` `emitModule`): `gen-corpus-lean.mjs` translates each golden module alone, so a user in module B of a refused declaration of module A emits a call to a name that is not defined and fails `lake build` (loud, but not a registered refusal). No corpus declaration is refused today, so nothing is live.

## Deliverables

- `translateProgram`/`gen-corpus-lean.mjs`: compute the refusals of every module first (`moduleRefusals`), then emit each module with the foreign refusals as input to the closure; the oracle (`translatorRefusals`) the same.
- A two-module test (refused callee in A, user in B → `TSL-E507` line in B, source map row, oracle refusal).

## Acceptance criteria

- [ ] the two-module test passes; `gen-corpus-lean.mjs --check` byte-identical
- [ ] `pnpm check` exits 0
