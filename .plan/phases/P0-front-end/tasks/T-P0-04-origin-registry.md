---
id: T-P0-04
title: "Declaration-origin resolver and library model registry"
phase: P0
lane: front
status: claimed
owner: codex-p0-04
claimed_at: 2026-09-26T22:44:26Z
size: M
priority: critical-path
depends_on: [T-P0-03]
human_gate: null
touches:
  - "packages/front/src/origin.ts"
  - "packages/front/test/origin.test.ts"
  - "packages/front/test/fixtures/origin/**"
  - "packages/front/src/registry/index.ts"
  - "packages/front/src/registry/es.ts"
  - "scripts/check-front-hygiene.mjs"
  - "scripts/check-steps/70-front-hygiene.mjs"
kpis: [TSL-M3]
adrs: [ADR-EL-005]
evidence: [EV-18]
---

# T-P0-04 — Declaration-origin resolver and library model registry

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** [T-P0-03](T-P0-03-project-loader.md)
> **Unblocks:** [T-P0-05](T-P0-05-type-mapper.md)

## Goal

`resolveOrigin(expr)` classifies any referenced symbol as `local` / `package@version/module#export` / `lib:es/...`, and `registry.lookup(origin)` returns a library model id or `undefined`. Recognition never looks at name text.

## Why

The legacy extractor recognizes Effect/Schema by comparing text (53 `.text === "…"` sites) and is fooled by renamed imports and local look-alikes (EV-02). EV-18 proves the checker gives the declaration path: `E.gen` → `effect/dist/effect.d.ts`, while a local `Effect.gen` stays local (ADR-EL-005).

## Read first

- [EV-18](../../../../.research/evidence/EVIDENCE-LOG.md)
- [TS7 cookbook › Declaration origin](../../../reference/TS7-API-cookbook.md)
- [TSIR outline › Library model ids](../../../reference/TSIR-v0-outline.md)

## Deliverables

- `origin.ts`: `resolveOrigin(checker, program, node) → Origin | undefined` (symbol → aliased symbol → first declaration path → nearest `package.json` name/version, with case-insensitive path handling; ES lib files → `lib:es`)
- `registry/index.ts` (the registry API; per-area entry files are auto-loaded, so later adapters add `registry/<area>.ts` without touching shared files) and `registry/es.ts`: `LibraryRegistry` mapping `LibModelId` keys to entries `{ id, kind: 'fn'|'method'|'type', arity, status: 'modelled'|'opaque' }`. Seeded with the ES built-ins the P1 library will model (Array.prototype.map/filter/find/some/every/reduce/slice/concat/includes/indexOf/join, String.prototype.slice/indexOf/startsWith/endsWith/includes/split/trim, Math.floor/min/max/abs, Number.isInteger/isFinite/isNaN, Object.keys/entries/hasOwn)
- a test project reproducing EV-18 (aliased `effect` import, a local look-alike, `effect/Array`) plus ES lib calls
- `scripts/check-front-hygiene.mjs` + step `70-front-hygiene.mjs`, created **now** so every later front-end task is held to it (it used to be created by T-P0-EXIT, after the tasks it guards; review minor): it fails on positional child access (`children[N]`, `kids(`), `kind === "…"` string comparisons, `.text ===`/`getText() ===` comparisons in `packages/front/src`, and on corpus/qadi function names appearing in `packages/*/src` (the TSL-M2 idiom proxy)

## Instructions

1. Get the symbol with `getSymbolAtLocation`. If the symbol has the Alias flag, use `getAliasedSymbol`. For property accesses (`E.gen`), resolve the property symbol (as in EV-18).
2. Derive the package by walking up from the declaration file to the first `package.json`. Cache per directory.
3. Method calls on built-in types (`arr.map`): resolve the property symbol. **ES lib declarations live under `bundled:///libs/lib.es5.d.ts` etc. in TS 7, not in `node_modules/typescript/lib`** (verified, review I3), so special-case the `bundled:///libs/` prefix → `lib:es/Array#prototype.map`. Don't walk up to a package.json for them.
4. Registry keys are strings in the format of the outline. Missing entries are **not** errors here (the lowering decides opaque vs refuse).

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/origin.test.ts` passes, including: renamed import recognized; local look-alike NOT recognized; `arr.map` → `lib:es/Array#prototype.map`
- [ ] `grep -nE "\.text ===|getText\(\) ===" packages/front/src/origin.ts packages/front/src/registry.ts` is empty
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Type-only imports and re-export chains (`export * from`) need `getAliasedSymbol`, possibly repeatedly. Test a two-hop re-export.
- Don't key the registry on the effect version's exact patch. Key on the package name + module + export, and store version ranges on the entry.

## Out of scope

- Adapter semantics for Effect (P5)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
