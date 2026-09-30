---
id: T-P2-38
title: "A call of a zero-parameter local lambda is emitted without its unit argument"
phase: P2
lane: translate
status: done
owner: omp-translate-40
claimed_at: 2026-09-30T17:00Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/zero-arg-call.test.ts"
  - "packages/translate/test/fixtures/zero-arg-call/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-38 — Zero-argument call of a local lambda

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Found by:** T-P0-54 (omp-front-54, 2026-09-29), while building its probes.

## Goal

`f()` where `f` is a local lambda with no parameters emits `f ()`.

## Why

A zero-parameter lambda is emitted `fun () => do …` (a function of `Unit`), but the call emission (`case "call"` in `expr.ts`) joins the callee with no arguments, `let f_7 ← f`, which Lean rejects (`f` is a function, not a `JsResult`). A zero-parameter MODULE function is a `def` with no binder, where `← g` is right, so the fix distinguishes local (`l:`) callees. Probe (`packages/front/test/fixtures/scope/captures.ts`, `shorthand`):

```ts
export function shorthand(k: number): { readonly k: number } {
  const f = (): { readonly k: number } => ({ k })
  return f()
}
```

## Acceptance criteria

- [x] the probe builds in Lean and agrees with Node (`#guard`), fails on `main` at T-P0-54
- [x] `node scripts/gen-corpus-lean.mjs --check`
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30T17:45Z · omp-translate-40 · claimed → review
- Branch: `tsl/T-P2-38-zero-argument-lambda-call`, STACKED on `tsl/T-P2-37-local-types-scope` (on `tsl/T-P2-40-fresh-name-capture`); merge in that order.
- Did: the fix is made consistent rather than local-callee-only. `types.ts`: a `fn` type of no parameter is `(Unit → TsLean.JsResult ε R)` (it was a bare `JsResult`, so a parameter `g: () => number` could not take the lambda `fun () => do …`, and as a value it would have been computed where created). `expr.ts`: a call of a LOCAL callee (`l:`: a lambda, a parameter, an alias of either) with no argument applies it to `()`; a MODULE function of no parameter stays a `def` with no binder called as `← five`, and as a function VALUE it is emitted `(fun () => five)`. A thunk's body therefore runs at each call, never at creation (`lazyThrow(0)` returns 0 without running the throwing thunk).
- Acceptance: `pnpm vitest run packages/translate/test/zero-arg-call.test.ts` → 1/1: 8 real-Lean `#guard` rows vs FRESH Node runs — `shorthand(3).k` = 3 (the task probe), `thunkParam(4)` = 9 (lambda passed to a `() => number` parameter), `lazyThrow(0)` = 0 / `lazyThrow(2)` throws, `passModuleFn(1)` = 6 (module function as a value), `callTwice(2)` = 6, `thunks([1,2])` = 9 / `thunks([])` = 0 (thunks in a list, called in a `for…of`). Against the pre-fix source (`git stash` of `src`): fails (Type mismatch ×4, failed to synthesize instance ×3). `gen-corpus-lean --check` → 129 files byte-identical (no zero-parameter function type in the goldens: counted 0); every translator fixture emits byte-identically.
- Gates (6cc6e6f): `pnpm check` → exit 0 (6m55s, vitest 4024/4024 + 7/7); `pnpm tsc -p packages/tsconfig.json` → 0; `gen-corpus-lean`/`gen-tsir-goldens`/`gen-lean-grids`/`gen-loop-examples` `--check` twice → all 0; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → success; `check-lean-axioms` ×4 → clean; `check-plan` → 0.
- Deviations: touches narrowed at claim (test glob → `zero-arg-call.test.ts` + its fixture; T-P4-10 held `oracle.test.ts`) and `packages/translate/src/types.ts` added (the Unit parameter of the type). The goal's "distinguish local callees" is kept; the type change is what makes a local callee that is a PARAMETER (not a lambda) take `()` too.
- Open: none.

### 2026-09-30 · omp-reviewer · review → done
- Front matter still said `claimed` (the implementer's `→ review` entry did not flip it); set to `done`. `packages/translate/src/funs.ts` added to touches (reviewer fix below).
- Finding (fixed by the reviewer, commit "T-P2-38: reviewer: a module function read as a value is emitted before its reader"): a module function read as a VALUE was not an edge of the use graph (`callGraph` counted calls only), so a reader ordered before the function (`const g = seven; return g() + a`, `twice(five)` from a function sorting before `five`) emitted `(fun () => seven)` before `def seven`: `Unknown identifier` (loud; the task's own `passModuleFn` passed by ordering luck). `collectCallees` now counts `v:` value reads; regression row `aliasLater(1) = 8` in `zero-arg-call.test.ts` (fails without the fix: `Unknown identifier seven`); the `let f_10 ← f ()` assertion made counter-independent (`/let f_\d+ ← f \(\)/`). Corpus and EmittedLoops byte-identical.
- Probes (reviewer harness, real Lean vs fresh Node): 9/9 — a throwing local thunk passed to `apply` and not called returns `n` (Node 3), called throws; a throwing MODULE function of no parameter passed as a value and not called; `const g = five; g()`; a thunk returning a thunk; `twice(five)`; an inline thunk; before the fix 2 of them did not elaborate.
- Gates on this commit: tsc → 0; `pnpm vitest run packages/translate` → 287/287; `gen-corpus-lean --check` → 129 byte-identical (the `Unit →` type change touches no merged proof: no zero-parameter function type in the corpus); check-plan → 0. Full gates at the stack top (see T-P2-37 entry).
- Decision: approved (with the reviewer fix), merged.
