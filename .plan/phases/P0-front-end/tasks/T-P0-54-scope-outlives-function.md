---
id: T-P0-54
title: "A function's parameter names stay in the lowering scope after the function: name-based captures over-approximate"
phase: P0
lane: front
status: in-progress
owner: omp-front-54
claimed_at: 2026-09-29T12:00:00Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/lower-module.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/front/src/lower/context.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/gen.ts"
  - "packages/front/src/tsir-scope.ts"
  - "packages/front/src/origin.ts"
  - "packages/front/src/types.ts"
  - "packages/front/src/index.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/test/scope.test.ts"
  - "packages/front/test/fixtures/scope/**"
  - "packages/front/test/fixtures/scope-silent/**"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/lower-gen.test.ts"
  - "packages/front/test/lower-stmt.test.ts"
  - "packages/front/test/specs.test.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/libconst-rows.test.ts"
  - "packages/translate/test/local-callee.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-160
---

# T-P0-54 — The lowering scope outlives the function

> **Status:** `in-progress` · **Size:** S · **Lane:** front · **Priority:** critical-path
> **Found by:** T-P5-02 (omp-adapters, 2026-09-29)

## Goal

Lowering one module-level declaration leaves `ctx.scope` as it found it, so a later declaration's name-based analyses (`collectCaptures` in `lower/expr.ts`) see only its own locals.

## Why

`lowerFunctionLikeBound` (`lower/module.ts`) binds each parameter with `declareLocal`, and nothing removes it after the function: the module's `LowerContext.scope` accumulates every earlier function's parameter names (block locals are restored by `lowerBlock`, parameters are not). `collectCaptures` then counts an identifier as a capture when its NAME is in scope. Observed in T-P5-02: `genRow`'s generator in `packages/front/test/fixtures/effect-adapter/rows.ts` listed `l:n` (its own `const n`) as a capture because an earlier function of the module, `syncRow`, has a parameter `n`. The Effect adapter now reads generator captures off the TSIR (`lower/gen.ts` `tsirCaptures`); lambdas still use the name scan. Not known to change emitted Lean (captures are metadata), but R-Capture (TSL-E302) reads them.

**Reviewer finding (omp-reviewer, T-P5-02 review, 2026-09-29): it is not only an over-approximation of captures — it can UNDER-approximate refusals.** `lowerIdentifier`/`lowerCall` (`lower/expr.ts`) resolve a name by symbol first (`resolveModuleDecl`), then by the stale NAME scope, then `LIB_CONSTS`. A name that is neither a collected module declaration nor a local of the current function — an ambient declaration of a `.d.ts` in the program (not lowered, so not collected), or a library constant such as `NaN`/`Infinity` — resolves to an EARLIER function's parameter of the same name. Probe (reviewer scratch, rebased T-P5-02 = main + T-P3-08): `amb.d.ts` declares `q: number` and `qf(n: number): number`; `scope.ts` has `f(q, qf, NaN, Infinity)` and then `g() { return q + 1 }`, `h(n) { return qf(n) }`, `nan() { return NaN }`, `inf() { return Infinity > 0 }`, `lam = () => [1, 2].map((x) => x + q).length`. All six are `extracted` with codes `[]`; the TSIR of `g`/`h`/`inf`/`lam`/`nan` references `l:q`, `l:qf`, `l:Infinity`, `l:NaN`, locals bound nowhere in the function (`lam` lists `l:q` as a capture), and `translateProgram` emits `JsNum.add q …`, `qf n`, `return NaN` with those names unbound. Without `f`, `nan` resolves `NaN` through `LIB_CONSTS`, and `g`/`h` resolve to nothing (a refusal). Today the ill-scoped emission fails the Lean build (every probed name is unbound in Lean), so no silent wrong meaning was found, but the front-end reports an extraction that is not one, and a stale name that happens to denote a Lean constant of the right type would typecheck. The committed corpus is not affected: a scan of the 48 goldens finds no function with an unbound local reference (94 functions).

## Instructions

1. Save and restore `ctx.scope` around each top-level declaration (functions, class members, accessors), or scope the parameters to the function body.
2. Re-derive lambda captures and check that no `TSL-E302` outcome changes; if one does, measure it against Node.
3. Regenerate goldens (captures are in the TSIR) and list the changes.

## Acceptance criteria

- [ ] a regression test: a lambda in a function after one whose parameter shares a name with the lambda's own local has no such capture
- [ ] a regression test: a function that names an ambient `.d.ts` value (and one that names `NaN`) after a function with a parameter of that name does not reference the earlier parameter (it resolves as it would alone: `LIB_CONSTS`, or a located refusal)
- [ ] a TSIR well-scopedness check (every `var`/`call` local reference of a function is bound by its parameters, a `let`, a loop/catch binding or an enclosing lambda parameter) runs on every extracted function, so an ill-scoped reference is a located refusal or an internal error, never an `extracted` outcome
- [ ] `node scripts/gen-tsir-goldens.mjs --check` after regeneration; status changes listed
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
