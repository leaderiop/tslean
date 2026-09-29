---
id: T-P0-54
title: "A function's parameter names stay in the lowering scope after the function: name-based captures over-approximate"
phase: P0
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/lower-module.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P0-54 — The lowering scope outlives the function

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** T-P5-02 (omp-adapters, 2026-09-29)

## Goal

Lowering one module-level declaration leaves `ctx.scope` as it found it, so a later declaration's name-based analyses (`collectCaptures` in `lower/expr.ts`) see only its own locals.

## Why

`lowerFunctionLikeBound` (`lower/module.ts`) binds each parameter with `declareLocal`, and nothing removes it after the function: the module's `LowerContext.scope` accumulates every earlier function's parameter names (block locals are restored by `lowerBlock`, parameters are not). `collectCaptures` then counts an identifier as a capture when its NAME is in scope. Observed in T-P5-02: `genRow`'s generator in `packages/front/test/fixtures/effect-adapter/rows.ts` listed `l:n` (its own `const n`) as a capture because an earlier function of the module, `syncRow`, has a parameter `n`. The Effect adapter now reads generator captures off the TSIR (`lower/gen.ts` `tsirCaptures`); lambdas still use the name scan. Not known to change emitted Lean (captures are metadata), but R-Capture (TSL-E302) reads them.

## Instructions

1. Save and restore `ctx.scope` around each top-level declaration (functions, class members, accessors), or scope the parameters to the function body.
2. Re-derive lambda captures and check that no `TSL-E302` outcome changes; if one does, measure it against Node.
3. Regenerate goldens (captures are in the TSIR) and list the changes.

## Acceptance criteria

- [ ] a regression test: a lambda in a function after one whose parameter shares a name with the lambda's own local has no such capture
- [ ] `node scripts/gen-tsir-goldens.mjs --check` after regeneration; status changes listed
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
