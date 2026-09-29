---
id: T-P0-57
title: "A module's externals omit the opaque external a modelled library entry falls back to"
phase: P0
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P0-54]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/tsir-scope.ts"
  - "packages/front/test/**"
  - "fixtures/golden/tsir/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P0-57 — Externals from the lowered calls

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** T-P0-54 (omp-front-54, 2026-09-29): the first draft of the TSIR well-scopedness check also required every `extCall.ext` to be declared by its module, and it failed on the corpus.

## Goal

Every `extCall` of a module names an external that module declares (`TsirModule.externals`), and the scope check of `packages/front/src/tsir-scope.ts` enforces it.

## Why

`collectExternals` (`lower/module.ts`) walks the SOURCE calls and skips every callee whose origin has a registry entry. A `modelled` entry whose call SHAPE the facade does not model (`xs.every((s, i) => …)`: the callback observes the index) is lowered to the opaque external instead (`unmodelledCallShape`, T-P0-29/T-P0-30), so the TSIR calls `x:es/ReadonlyArray#prototype.every` while the module's `externals` does not list it: `fixtures/golden/tsir/apps__field-path-shape.tsir.json` (`samePath`, `isStrictPrefix`) lists only `x:es/ReadonlyArray#prototype.slice`. The Lean corpus is unaffected (`gen-corpus-lean.mjs` derives `External.lean` from the call sites), but a consumer that reads `module.externals` (signatures, trust assumptions, reports) misses the external.

## Instructions

1. Derive a module's externals from the lowered TSIR `extCall`s (one entry per id, the signature from the call site as today), or add the fallback's external where the fallback is chosen.
2. Add the check to `scopeViolations`: an `extCall.ext` not declared by its module is a violation.
3. Regenerate the goldens; list the changed `externals`.

## Acceptance criteria

- [ ] `apps__field-path-shape` lists `x:es/ReadonlyArray#prototype.every`
- [ ] the scope check rejects an undeclared external (unit test) and passes on the corpus
- [ ] `node scripts/gen-tsir-goldens.mjs --check` and `node scripts/gen-corpus-lean.mjs --check` after regeneration
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
