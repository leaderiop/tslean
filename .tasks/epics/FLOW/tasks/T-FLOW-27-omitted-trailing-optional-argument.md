---
id: T-FLOW-27
title: "A call that omits a trailing optional parameter passes `none` for it (ill-typed Lean, 0 refused)"
phase: FLOW
lane: translate
status: review
owner: wf7-impl-T-FLOW-27
claimed_at: 2026-11-30T00:10:24Z
size: S
priority: normal
depends_on: [T-FLOW-26, T-FLOW-17]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/omitted-optional-argument.test.ts"
  - "packages/translate/test/fixtures/omitted-optional-argument/**"
  - "packages/translate/test/wellformed.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02]
findings: [C01.21]
fulfils: []
relates: [T-FLOW-17, T-FLOW-25]
---

# T-FLOW-27 — A call that omits a trailing optional argument

> **Filed 2026-10-10 under PROTOCOL §6.5** ([claude-filer-flow17-chk35-gaps]) from the T-FLOW-17 reviewer's handoff (gap (a), "to be filed"). Pre-existing on main; loud (Lean rejects the module), not a silent miscompile. Order: V8 on `packages/translate/src/expr.ts` after T-FLOW-26 (which follows T-FLOW-25, T-FLOW-17, T-BLT-25/31/32/34 and T-CHK-25).

## Goal
`optParam(n)` for `optParam = (n: number, g?: Fn) => ...` lowers to Lean that elaborates and agrees with Node: the omitted optional parameter receives `none`. Or the shape is refused with a located code. No module with `0 refused` that Lean rejects.

## Why
Reproduced 2026-10-10 on main at 54e86f71 (`extractProgram` + `translate` + real Lean, scratchpad scripts):

```ts
export type Fn = (x: number) => number
export const optParam = (n: number, g?: Fn): number => (g === undefined ? n : g(n))
export const callOmit = (n: number): number => optParam(n)
```

`translate()` reports both `emitted`; the Lean of `callOmit` is `let optParam_6 ← TsLeanCorpus.B.optParam n` and Lean reports `Type mismatch: optParam n has type Option (JsNum -> JsResult ?m JsNum) -> JsResult ?m JsNum but is expected to have type JsResult ε ?m`. The same holds for a non-function optional parameter (`(n: number, k?: number)` called as `optNum(n)`), so it is every trailing optional parameter, not only function-typed ones. The call with the argument present (`optParam(n, (x) => x + 1)`) emits `(some (fun ...))` and elaborates. The translator's call case (`emitArgs`, `case "call"`) emits exactly the arguments TSIR carries; the callee's signature (`moduleFunctionSig`) is known and has more parameters.

## Findings addressed
- **C01.21** (new, `.tasks/FINDINGS.md`): closed in full by the Deliverables.

## Decision
- **D-02 Decision 6:** the translator pads from the callee's declared signature; nothing is left to Lean's unification. Decide in step 1 whether the padding is in the translator (the callee's signature is available there) or in the front's call lowering (the TSIR then carries an explicit `undefined`); prefer the translator, and amend `touches` per §6.3 if the front is chosen.

## Read first
- `packages/translate/src/expr.ts` `case "call"` and `emitArgs`; `moduleFunctionSig`; T-FLOW-17 handoff (gap (a)).

## Deliverables
- Missing trailing parameters whose type is `Option _` get `none` in the call (same for `libCall`-free program callees; a library callee is unchanged); a missing parameter that is NOT optional cannot occur (TypeScript rejects it), and the translator refuses (a located code) if it ever does rather than emitting a short call.
- `omitted-optional-argument.test.ts` + fixture: Node-vs-real-Lean rows for omitted, present and explicit `undefined` arguments, a function-typed and a plain optional, two trailing optionals with one given, a local lambda callee, a recursive group, and a text row.

## Instructions
1. Reproduce; decide translator vs front; red first.
2. Implement; mutation (padding removed, padding on the wrong side, `none` for a non-optional, off-by-one with two optionals): each fails a named test.
3. Translate suite, five generators `--check`, census `cmp`.

## Tests replaced (deleted / moved)
- **New at the interface:** `omitted-optional-argument.test.ts`.
- **Deleted (waste):** none.
- **Kept unchanged (regression guards):** `callee-option-unwrap.test.ts`, `flow-conversions.test.ts`.

## Acceptance criteria
- [x] `optParam(n)` and `optNum(n)` elaborate and agree with Node (Node-vs-Lean rows).
- [x] Mutations as in step 2 each fail a named test.
- [x] Goldens, corpus and census unchanged or justified; generators `--check` exit 0; `node scripts/check-plan.mjs` exits 0.

## Out of scope
- `x ?? e` over a lambda constant (T-FLOW-25); a module constant initialised by a call (`TSL-E502`, specified: spec 008 "Make it a function").

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T00:25Z · wf7-impl-T-FLOW-27 · in-progress → review
- Did: step 1 decision: the translator pads (D-02 Decision 6; the callee's signature is there, the front is unchanged, so no TSIR change). `packages/translate/src/expr.ts`: `case "call"` appends `omittedArguments(callee, args.length, ctx)` after the given arguments; `calleeParams` reads the declared parameter types (a module function's `facts.functions` signature, else the `fn` type of a local or module constant, one `Option` layer unwrapped as `optionCallee` does). Each omitted parameter of an `Option` type is `none`; any other omitted parameter is a located `TSL-E500` ("the call of `f` omits its parameter i of n, which is not optional ..."), never a short application. A rest parameter is never omitted (the front packs the trailing arguments, tsir/0.6). A local callee given no argument whose parameter is optional gets `none`, no longer the `()` thunk. `libCall` (library callee) is unchanged. New `packages/translate/test/omitted-optional-argument.test.ts` + fixture `packages/translate/test/fixtures/omitted-optional-argument/` (5 tests, 53 Node-vs-real-Lean rows: function-typed and plain optional omitted/present/explicit `undefined`; two trailing optionals none/first/both/first-`undefined`; a local lambda callee; a mutual recursive group and a self-recursive callee whose recursive calls omit it; only-optional callees with no argument (local lambda and module function); a text row; the emission shape; the non-optional refusal on hand-cut TSIR; a wrong-value control).
- Acceptance:
  - [x] `pnpm vitest run packages/translate/test/omitted-optional-argument.test.ts` -> exit 0, 5 passed (red before the fix: 3 failed, Lean `Type mismatch: optParam n has type Option (...) -> JsResult ...`; commit 7593d288).
  - [x] mutations (scratch script, `packages/translate/src/expr.ts`), each fails a named test: M1 padding removed -> "every row agrees with Node ..." + "the omitted parameters are `none` ..."; M2 padding before the given arguments -> the same two; M3 `none` for a non-optional (`if (false)`) -> "a call that omits a parameter that is not optional is refused ..."; M4 off by one (`slice(given + 1)`) -> rows + shape + refusal (3 failed); M5 off by one the other way (`slice(given - 1)`) -> 4 failed. 5/5 killed, 0 survivors.
  - [x] generators `--check`: `gen-corpus-lean` exit 0 (132 corpus files byte-identical), `gen-tsir-goldens` exit 0 (49 byte-identical), `gen-loop-examples` exit 0, `gen-lean-grids` exit 0 (up to date), `gen-lean-tokens` exit 0. Corpus Lean unchanged, so the digest's inputs are unchanged (not regenerated). Census: `node scripts/tsl-census.mjs` on the branch and on a clean detached worktree at the claim commit 514e0fe6, same ../qadi (a3ac039a): `qadi.json` `cmp` identical; both restored. `--translate` (e2e) exits 1 identically on both sides (`invalid tsl-report/1: duplicate declaration id "v:src/Permission.ts#createPermissionGroup"`, pre-existing, filed as T-CHK-46, todo); no e2e census written on either side, the committed `qadi-e2e.json` untouched.
  - `pnpm vitest run packages/translate` -> exit 0, 89 files, 1041 passed.
  - translator consumers: `pnpm vitest run packages/cli/test/cast-assumption-report.test.ts packages/cli/test/drt-post-state.test.ts packages/cli/test/scale-bound.test.ts packages/front/test/field-callee.test.ts packages/tsir/test/spread-calls.test.ts tests/differential/for-of-head.differential.test.ts packages/cli/test/verify.test.ts packages/smt` -> exit 0, 24 files, 344 passed.
  - `pnpm typecheck:packages` -> exit 0; `node scripts/check-front-hygiene.mjs` -> exit 0 (ok); `node scripts/check-plan.mjs` -> exit 0 (526 valid; the 2 stale-tracker warnings of a task branch).
  - `git diff --stat main...HEAD`: only `touches` paths and this task file; no tracker edit.
- Tree: a7583a2a0f6f30276638c85cfea7991fb4ab9123 (b1b57270, before this entry); base main 514e0fe6 (the claim commit).
- Baseline-only: not run (full `pnpm check` not required by §7: the diff touches no `scripts/**`, `vitest.config.*`, `package.json`, lockfile, lakefile, toolchain or `schema.ts`).
- Probes: M1-M5 above, 5 killed, 0 survivors.
- Regenerated artifacts: unchanged (goldens, corpus byte-identical; digest inputs unchanged).
- Flakes: none (load 2.2 to 9.6).
- Evidence: commits 7593d288 (red), 4bd1a6b6 (fix), b1b57270.
- Deviations: 1. Scope amendment (§6.3): `packages/translate/test/wellformed.test.ts` added to `touches`. Its hand-built TSIR ("closes the throw effect over the call graph") calls `inner()` with no argument while `inner` takes `x: number`: exactly the short (ill-typed) application this task refuses, so it became `TSL-E500`. The call now passes `x`; the test's subject (throw-effect closure) is unchanged. No claimed/in-progress/review task touches that file (§3.4 checked: only `todo` tasks list `packages/translate/test/**`). 2. No `fixtures/README.md` row: the fixture lives under `packages/translate/test/fixtures/`, like every sibling translate-test fixture (none has a row).
- Open: none new (the e2e census failure is T-CHK-46). A trailing `void`-typed parameter (TypeScript lets a call omit it) is not `Option` in the model and would be refused with the new `TSL-E500` rather than emitted short; not probed.
- Next: reviewer: rebase, re-run the test file, M1-M4, the five generators `--check`, the translate suite; the corpus is byte-identical, so R4 is a no-op.
