---
id: T-P0-54
title: "A function's parameter names stay in the lowering scope after the function: name-based captures over-approximate"
phase: P0
lane: front
status: done
owner: omp-front-54
claimed_at: 2026-09-29T21:25:00Z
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
  - "packages/front/src/specs.ts"
  - "packages/translate/test/stmt.test.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/libconst-rows.test.ts"
  - "packages/translate/test/local-callee.test.ts"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
  - ".plan/phases/P0-front-end/tasks/T-P0-56-shadowed-local-ids.md"
  - ".plan/phases/P0-front-end/tasks/T-P0-57-externals-from-lowered-calls.md"
  - ".plan/phases/P2-translator/tasks/T-P2-37-translator-local-types-scope.md"
  - ".plan/phases/P2-translator/tasks/T-P2-38-zero-argument-lambda-call.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-160
---

# T-P0-54 — The lowering scope outlives the function

> **Status:** `review` · **Size:** S · **Lane:** front · **Priority:** critical-path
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

- [x] a regression test: a lambda in a function after one whose parameter shares a name with the lambda's own local has no such capture
- [x] a regression test: a function that names an ambient `.d.ts` value (and one that names `NaN`) after a function with a parameter of that name does not reference the earlier parameter (it resolves as it would alone: `LIB_CONSTS`, or a located refusal)
- [x] a TSIR well-scopedness check (every `var`/`call` local reference of a function is bound by its parameters, a `let`, a loop/catch binding or an enclosing lambda parameter) runs on every extracted function, so an ill-scoped reference is a located refusal or an internal error, never an `extracted` outcome
- [x] `node scripts/gen-tsir-goldens.mjs --check` after regeneration; status changes listed
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29T22:05Z · omp-front-54 · claimed → review
- Did: lexical local scope keyed by the checker's symbol (`lower/context.ts`: `locals: Map<symbolId, LocalId>`, `bindLocal`, `localOf`, `withLocalScope`, `bug`; `ctx.scope` name table removed), entered/exited per function (incl. mono instances, methods, accessors), lambda, block, for/for…of (binding over the body only, iterable outside), catch (handler only), each switch case, generator body; a `let` binds AFTER its initializer; invariant "no local survives a top-level declaration" (internal error). Resolution of locals, callees, assignment roots, Effect member receivers and lambda captures by symbol (shorthand `{ k }` via the value symbol, which also fixes shorthand resolution). `LIB_CONSTS`, `Array.isArray`/`Object.is`, `new Map/Set` only when the root's symbol is the ES library's (`origin.ts` `isEsGlobalAt`); unresolved references get a precise E213 detail (ambient `.d.ts` value / local outside its TSIR scope). TSIR well-scopedness check `packages/front/src/tsir-scope.ts` (`scopeViolations`, `assertWellScoped`: `l:` bound per EL-COMP-005 §5.1, lambda captures bound at creation, `v:` present, spec `l:__result`), run on every `extractProgram` result after annotation: a violation throws `ts-lean internal error`. Monomorphization `typeBindings` keyed by type-parameter symbol (`types.ts`, `module.ts`). Translator (`translate/src/expr.ts`): a row for every numeric `libConst` (`LIB_CONST_VALUES`, numLit of the JS value; unknown model throws instead of emitting an unbound identifier); a local callee (`l:f`) no longer takes a same-named module function's signature. Spec EL-COMP-005 1.7 §5.1 + §7 sentence, spec/README 1.158, CCR-EL-160.
- Acceptance: (1) `pnpm vitest run packages/front/test/scope.test.ts` → 16 passed (`later`/`ownParam` lambdas: captures [] ); (2) same file: `g`/`h`/`lam` refused TSL-E213 "names an ambient declaration", `nan`/`inf` → `libConst lib:es/NaN#value`/`Infinity#value`, `shadowNaN` → `l:NaN`; (3) same file: unit tests of the check + "runs on every extraction result" (an `annotate` hook injecting `l:elsewhere` rejects with the internal error); failing-first: with `packages/front/src` and `packages/translate/src` stashed (main's sources) 8 of 16 fail and `libconst-rows.test.ts` does not load; `local-callee.test.ts` fails on main's translator (`f (some …)`); (4) `node scripts/gen-tsir-goldens.mjs --check` ×2 → 48 byte-identical after regeneration; `node scripts/gen-corpus-lean.mjs --check` ×2 → 128 byte-identical; (5) `pnpm check` → exit 0 (131 files / 3755 tests; load avg 6–8 at start, no timeout re-runs needed). Also: `pnpm tsc -p packages/tsconfig.json` → 0; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests tsl-oracle` → 227 jobs OK; `check-lean-axioms` TsLean/TsLeanCorpus/TsLeanCorpus.Oracle/TsLeanProofs → clean; `check-registries`/`check-links`/`check-ccr` → OK (154/154); `check-plan` → 222 valid (overlap warnings only).
- Silent variant (instruction 4 of the brief): FOUND. `declare const none: number | undefined` (a host global) read by `ambientNone()` after `keep(none: number | undefined)`: on main `ambientNone` is `extracted` as `return l:none`, the emitted `return none` type-checks as `Option.none`, `#eval` → `some (Except.ok none)`, while Node with `globalThis.none = 7` returns 7. Fixture `packages/front/test/fixtures/scope-silent/`, test in `scope.test.ts` (refused TSL-E213 now; fails on main).
- Status changes: goldens: none (0 of the 48 modules; 94 functions, 6 constants). TSIR metadata: false self-captures removed from `batchDecide` (l:role), `flattenAllOf`/`flattenAnyOf`/`simplify` ×2 (l:child), and the derived `ownership.escapingLocals` (l:role dropped; simplify-policy reordered). Lean corpus byte-identical. qadi census (`node scripts/tsl-census.mjs`, main 6a3e321 vs branch): `.reports/tsl/census/qadi.json` byte-identical (35/564 extract, 42 modules), no internal error. Scope census of the committed goldens with the new check: main 5 violations (all ill-scoped captures above; 0 unbound `var`/`call` refs, matching the reviewer's 0 of 94), branch 0.
- Audit of other name-keyed tables: lambda captures (T-P0-34 `collectCaptures`) → symbol-based (fixed); `lateCapturedWrite` already by symbol (its name pre-filter now from the live scope); `scanCaptureMutations` by name → conservative over-refusal only → T-P0-56; `LIB_CONSTS`/`Array.isArray`/`Object.is`/`new Map|Set` by spelling → gated by symbol (fixed; `localMath`, `paramNumber`, `localArray`, `importedInf` probes in `fixtures/scope/shadow.ts`); monomorphization `typeBindings` by type-parameter name → by symbol (fixed; an inner generic lambda `<T,>(y: T) => y` inside `outer<T>` instance was typed at the outer T and extracted, Lean type error; now TSL-E111); mono planner candidates by name within one declaration's signature (probed with a nested generic signature: refused, no leak); translator `fnSigs` by name used for local callees (fixed); translator `ctx.locals` (narrowing types) function-wide by name, leaks out of blocks → loud Lean type error (probe `shadowNarrow`) → T-P2-37 (stmt.ts belongs to in-flight T-P2-32); `LocalId`s spelled by name so shadowed bindings share an id in the ownership/effect analyses → T-P0-56.
- Deviations: touches extended (context/stmt/gen/origin/types/index/effect adapter, test harnesses that seeded `ctx.scope` by name, new fixtures/tests, translate expr.ts + 2 new translate tests, spec 005/README, follow-up task files). Overlaps (check-plan warnings): T-PS-12 (module.ts, packages/front/test/**, goldens) and T-P2-32 (packages/translate/test/** — new files only, lean/TsLeanCorpus untouched). The brief asked the check to cover "every v: callee exists"; `extCall` membership in `module.externals` was also tried and fails on the corpus for a pre-existing reason → T-P0-57 rather than weakened.
- Open: T-P0-56 (shadowed LocalIds in analyses), T-P0-57 (externals from lowered calls, then the extCall check), T-P2-37 (translator `ctx.locals` scope), T-P2-38 (zero-arg local lambda call emits `← f`). MERGE NOTE for T-PS-12: its `specs.ts` seeds `ctx.scope.set(RESULT_NAME, …)`/`ctx.scope.set(p.name, p.id)` — after this lands, bind the synthetic wrapper's parameters by symbol instead (`withLocalScope` + `bindLocal(ctx, parameter.name, name)` for each wrapper parameter, as `packages/front/test/specs.test.ts` now does), and update the `lowerSpecExpression` doc comment; the tsc gate fails loudly until then.
- Next: reviewer: re-run `pnpm vitest run packages/front/test/scope.test.ts packages/translate/test/libconst-rows.test.ts packages/translate/test/local-callee.test.ts`, the generators `--check`, and `pnpm check`; regenerate TRACKER on main (four new todo tasks).

### 2026-09-30T01:45Z · omp-reviewer · review → done
- Rebased onto `main` 36b138b (T-PS-12, T-PS-11, T-P2-32 merged since the branch point). Conflicts: `spec/README.md` (append-only cell: CCR-EL-160 renumbered **1.158 → 1.162**; EL-COMP-005 1.7 needed no change, `main` is at 1.6) and `packages/translate/src/expr.ts` `libConst` (T-P2-32's refuse-first vs this branch's `LIB_CONST_VALUES` rows: kept the rows; an unknown model is now the registered `TSL-E500` refusal instead of the branch's internal error, T-P2-32's convention).
- Merge hazard fixed (commit 0dfc3cc): T-PS-12's `packages/front/src/specs.ts` seeded `ctx.scope.set(__result …)`/`ctx.scope.set(p.name, p.id)` — `tsc` failed after the rebase (`Property 'scope' does not exist on type 'LowerContext'`, specs.ts:525/526). The spec wrapper's parameters (`__result`, then the function's) are now bound by the checker's symbol inside `withLocalScope` with `bindLocal`, asserting each id equals the function's parameter id (internal error otherwise); `lowerSpecExpression`'s doc comment updated. T-PS-12 spec tests re-run: `specs.test.ts`, `specs-wiring.test.ts`, `packages/cli/test/analyze.test.ts` (+ `scope.test.ts`, `libconst-rows.test.ts`, `local-callee.test.ts`) → 6 files / 40 tests passed.
- Rebase semantic conflict fixed (commit 4ce4e69): T-P2-32's `stmt.test.ts` used `lib:es/Math#PI` as its example of a constant without a facade row; this branch gives it a row, so the test now names `lib:es/Math#LN2` (no row in either table). Found by the first `pnpm check` run, which also had 19 timeout-only failures at load 105–215 from unrelated processes; the 12 failing files re-run alone → 955/955 passed, then the full re-run below.
- Verified: silent variant — with `main`'s `packages/front/src` + `packages/translate/src` checked out in this worktree, `scope.test.ts -t "silent variant"` → the refusal test FAILS (`ambientNone` extracted); on the branch → 2 passed (`TSL-E213`), Node `ambientNone()` = 7. Census: goldens differ from `main` only in lambda `captures`/`ownership.escapingLocals` metadata (5 false self-captures: `batchDecide` `l:role`, `flattenAllOf`/`flattenAnyOf`/`simplify` ×2 `l:child`; no status change; Lean corpus byte-identical). qadi census (`node scripts/tsl-census.mjs`) with the branch sources and with `main`'s sources → **byte-identical** outputs (35/564 extract, 42 modules). Note: both differ from the COMMITTED `.reports/tsl/census/qadi.json` (838+/447−), i.e. the tracked census on `main` is stale since earlier merges — not caused by this task; left untouched.
- **T-P0-58 (bare block) is NOT fixed by this task.** Reviewer probe on the rebased branch: `lowerStatement` still splices a bare `Block` into its parent (`withLocalScope` scopes the lowering's symbol table, but the TSIR list is flat and ids are per name); `tsir-scope.ts` accepts a second `let l:x` in the same list. `bareConst(3)` (`const x = 5; { const x = a * 2; if (x > 100) return x } return x`) → emitted `let x := 5; let x := mul …; return x` → Lean **6**, Node **5** (silent); the `let` variant `bare(2)` now fails to elaborate (`mutable variable x cannot be shadowed`, loud). Evidence recorded in T-P0-58.
- Gates (final): `pnpm check` → exit 0 (313 s, load 7–24 at the end; vitest 137 files / 3856 tests); `pnpm tsc -p packages/tsconfig.json` → 0; `gen-tsir-goldens --check` ×2 → 48 identical, `gen-corpus-lean --check` ×2 → 128 identical; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests tsl-oracle` → 0 (230 jobs); `check-lean-axioms` TsLean 1397 / TsLeanCorpus 2394 / Oracle 478 / TsLeanProofs 841 decls → clean; `check-registries`/`check-links`/`check-ccr` (158/158)/`check-dod-table` → 0; `check-plan` → 0.

