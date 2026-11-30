---
id: T-FLOW-27
title: "A call that omits a trailing optional parameter passes `none` for it (ill-typed Lean, 0 refused)"
phase: FLOW
lane: translate
status: done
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
  - "vitest.config.ts"          # §6.3 scope amendment (review F2): omitted-optional-argument.test.ts reaches the Lean toolchain, so it is listed in SPAWNING_TESTS (tests/vitest-projects.test.ts rule (d))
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

### 2026-11-30T01:40Z · wf7-rev-T-FLOW-27 · review → in-progress (changes requested)
- Reviewed: tip aaf83edb against main 4794cb5f (merge-base 514e0fe6), from the task worktree. Tracker diff on the branch is empty. `git diff --stat main...HEAD` shows only `touches` paths and this file. Deviation 1 (`wellformed.test.ts` amendment) is justified: the hand-built `inner()` call omitted the non-optional `x`. Deviation 2 holds: none of the 56 fixtures under `packages/translate/test/fixtures/` has a `fixtures/README.md` row.
- Re-run (reviewer):
  - `pnpm vitest run packages/translate/test/omitted-optional-argument.test.ts` -> exit 0, 5 passed (the wrong-value control is rejected, so real Lean ran).
  - `pnpm typecheck:packages` -> 0. `node scripts/check-front-hygiene.mjs` -> 0. `node scripts/check-plan.mjs` -> 0 (526 valid, 2 branch-stale warnings).
  - The `--check` form of `gen-tsir-goldens` (49 byte-identical), `gen-corpus-lean` (132 byte-identical), `gen-loop-examples`, `gen-lean-grids` and `gen-lean-tokens` -> each 0.
- Reviewer mutations (`expr.ts`, test file): R1 `()` thunk restored for a local callee with omitted parameters -> killed (rows, shape). R2 no refusal -> killed (refusal test). R3 `calleeParams` ignores local or constant callee types -> killed. R5 pads only the first omitted parameter -> killed. R6 module signatures ignored -> killed (3 tests). **R4 survives**: `const fn = resolved.k === "option" ? types.resolve(resolved.some) : resolved` replaced by `const fn = resolved` passes the new test file AND the whole `pnpm vitest run packages/translate` (89 files, 1041 passed).
- Throwaway interface probe (untracked fixture, removed): `optG = (n, g?: (x: number, k?: number) => number) => g === undefined ? n : g(n)` emits `g_some_6 n none` and agrees with Node in Lean. Under R4 it would be the short `g_some_6 n`, which Lean rejects while `translate()` reports `emitted`: the C01.21 class this task closes. Other probes: a rest parameter called with only its fixed argument gets `(TsLean.List.ofArray [])`, is not padded, and agrees with Node. The front refuses a default parameter (`k = 5`), a generic optional `y?: T`, and an optional parameter of an object-field function (`obj.f(n)`) before translation, so they are out of the translator's reach.
- Findings:
  - [x] F1. Add a fixture row in `omitted-optional-argument.test.ts` (Node-vs-Lean, and an emission-shape assertion) for an **Option-typed callee**: a narrowed optional function parameter whose own trailing optional the call omits, e.g. `export const optG = (n: number, g?: (x: number, k?: number) => number): number => (g === undefined ? n : g(n))` called as `optG(n, (x, k) => (k === undefined ? x + 1 : x + k))`. Assert that the body of `optG` contains `g_some_\d+ n none`. Done when mutation R4 above fails a named test.
- Baseline-only: not run (no full check: the outcome is not approval, §9 step 5).
- Load: 7.66 8.90 7.07 at start.

### 2026-11-30T00:34Z · wf7-impl-T-FLOW-27 · in-progress → review
- Did: F1. Fixture `packages/translate/test/fixtures/omitted-optional-argument/input.ts` gains `optG = (n: number, g?: (x: number, k?: number) => number) => g === undefined ? n : g(n)` (an Option-typed callee: `g` narrowed from `Option (…)`, its own trailing optional `k` omitted by `g(n)`), called as `callOptG(n) = optG(n, (x, k) => (k === undefined ? x + 1 : x + k))` and `callOptGOmit(n) = optG(n)`. `omitted-optional-argument.test.ts`: 6 new Node-vs-real-Lean rows (`callOptG`, `callOptGOmit` at 3, 0, -7; 59 rows in all) and the emission-shape assertion `bodyOf(emitted, "optG")` matches `/g_some_\d+ n none\n/`. `expr.ts` unchanged.
- Acceptance:
  - [x] F1: `pnpm vitest run packages/translate/test/omitted-optional-argument.test.ts` -> exit 0, 5 passed. Mutation R4 (`const fn = resolved.k === "option" ? types.resolve(resolved.some) : resolved` -> `const fn = resolved`, private scratch script, file restored) -> 2 failed: "every row agrees with Node in the real Lean compiler: omitted, present and explicit `undefined`" and "the omitted parameters are `none`, after the given arguments, one per omitted parameter". Killed.
  - `pnpm vitest run packages/translate` -> exit 0, 89 files, 1041 passed.
  - `pnpm typecheck:packages` -> 0; `node scripts/check-front-hygiene.mjs` -> 0 (ok); `node scripts/check-plan.mjs` -> 0 (526 valid, the 2 branch-stale tracker warnings).
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` -> 0 (49 byte-identical); `gen-corpus-lean.mjs --check` -> 0 (132 byte-identical). The change is test-only (a test fixture no generator reads), so the other generators and the census are unaffected.
  - `git diff --stat main...HEAD`: only `touches` paths and this task file; no tracker edit.
- Baseline-only: not run (full check not required by §7; the diff touches no scripts/config/lockfile/schema).
- Flakes: none. Load: 10.93 11.24 8.69 at start, 14.24 12.05 9.37 after the translate suite.
- Deviations: none.
- Open: none. Next: reviewer: re-run the test file and R4.

### 2026-11-30T02:40Z · wf7-rev-T-FLOW-27 · review → in-progress (changes requested)
- Reviewed: tip 6b0e0b26, rebased onto main 6763ae20 (only plan commits since 4794cb5f; new tip 5559d7e8), from the task worktree. Tracker diff on the branch is empty. F1 diff (fixture `optG`/`callOptG`/`callOptGOmit`, 6 rows, the `optG` shape assertion) matches the request; `expr.ts` unchanged since the last review.
- Re-run (reviewer, rebased tree):
  - `pnpm vitest run packages/translate/test/omitted-optional-argument.test.ts` -> exit 0, 5 passed.
  - `pnpm typecheck:packages` -> 0; `node scripts/check-front-hygiene.mjs` -> 0 (ok); `node scripts/check-plan.mjs` -> 0 (526 valid, 2 branch-stale warnings).
  - `--check` of `gen-tsir-goldens` (49 byte-identical), `gen-corpus-lean` (132 byte-identical), `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` -> each 0. R4 duty: no regenerated artifact listed; goldens and corpus byte-identical, so no-op.
- Reviewer mutations (private scratch scripts, files restored, `git status` clean): R4 (`const fn = resolved`) -> killed (rows + shape). X1 padding before the given arguments -> killed (rows + shape). X2 `none` for a non-optional (`if (false)`) -> killed (refusal test). Test-side: R4 + the `optG` shape line removed -> killed (rows); R4 + the `callOptG*` rows removed -> killed (rows + shape); R4 + both removed -> still killed (rows: the `optG` def itself fails to elaborate in the guarded module). 0 survivors.
- Full `pnpm check` (rebased tree 5559d7e8) -> exit 1, 5 failed / 10865 passed:
  - 3 KNOWN `evaluate-decision.differential` (baseline).
  - `packages/translate/test/scale-translate.test.ts` "20,000 locals in one function" (ratio 3.18 > 3): load flake; re-run alone -> 5 passed (load 11.77 13.68 11.73).
  - **`tests/vitest-projects.test.ts` "(d) a test file outside the list must not reach a child-process API (classify it as spawning)"**: fails, and fails again alone: `"packages/translate/test/omitted-optional-argument.test.ts (reaches a child-process API via packages/translate/test/support/lean-probe.ts): add it to SPAWNING_TESTS in vitest.config.ts"`. Caused by this task's new test file; not baseline.
- Baseline-only: no.
- Findings:
  - [x] F2. Add `"packages/translate/test/omitted-optional-argument.test.ts"` to `SPAWNING_TESTS` in `vitest.config.ts` (next to `callee-option-unwrap.test.ts`). `vitest.config.ts` is not in `touches`: amend `touches` per §6.3. T-FLOW-28 (in-progress) also lists `vitest.config.ts` for its own Lean test, so V8/V9 needs an ordering edge between T-FLOW-27 and T-FLOW-28 by a plan commit on `main` under the lock (e.g. T-FLOW-28 `depends_on` T-FLOW-27, since this task is further along), and `node scripts/check-plan.mjs` must exit 0. Because the diff will then touch `vitest.config.*`, §7 requires the full run. Done when `pnpm vitest run tests/vitest-projects.test.ts` exits 0 on the branch and the test file runs in the `spawning` project.
- Load: 8.81 9.97 8.91 at full-check start; 11.77 13.68 11.73 after.

### 2026-11-30T02:10Z · wf7-impl-T-FLOW-27 · in-progress → review
- Did: F2. `vitest.config.ts`: `"packages/translate/test/omitted-optional-argument.test.ts"` added to `SPAWNING_TESTS`, right after `callee-option-unwrap.test.ts` (commit 135e0c9d). `touches` amended (§6.3): `vitest.config.ts`, because the new test reaches the Lean toolchain through `test/support/lean-probe.ts` (rule (d) of `tests/vitest-projects.test.ts`). V8 ordering with T-FLOW-28 (claimed, it also lists `vitest.config.ts`): plan commit 3234a6d9 on `main` under the lock, T-FLOW-28 `depends_on` gains T-FLOW-27; `--write` then `--check-trackers` -> exit 0 (526 valid). Branch rebased onto 3234a6d9.
- Acceptance:
  - [x] F2: `pnpm vitest run tests/vitest-projects.test.ts` -> exit 0, 7 passed. `pnpm vitest run --project spawning packages/translate/test/omitted-optional-argument.test.ts` -> exit 0, 5 passed; `--project unit` on the same file finds no test file (it is in the unit project's exclude list).
  - `pnpm typecheck:packages` -> 0; `node scripts/check-front-hygiene.mjs` -> 0 (ok); `node scripts/check-plan.mjs` -> 0 (526 valid; 3 warnings: the 2 branch-stale trackers and the V9 active overlap T-FLOW-27/T-FLOW-28 on `vitest.config.ts`, ordered by the new edge).
  - No generator reads `vitest.config.ts` or the test file; goldens and corpus unchanged since the last review (`expr.ts` unchanged).
  - Full `pnpm check` (required by §7: the diff touches `vitest.config.*`), tree 135e0c9d -> exit 1, 4 failed / 10866 passed (320 files): the 3 KNOWN `evaluate-decision.differential` (baseline), and `packages/cli/test/drt.test.ts` "the right version but `lake build tsl-oracle` fails" (the fake lake's `--version` came back empty: the known load flake) -> re-run alone `pnpm vitest run packages/cli/test/drt.test.ts` -> exit 0, 30 passed (load 8.17 9.41 10.39). `tests/vitest-projects.test.ts` passed in the full run (7 tests). Every other check step passed.
  - `git diff --stat main...HEAD`: only `touches` paths and this task file; no tracker edit.
- Baseline-only: yes (after the documented single-test re-run of the drt load flake).
- Flakes: drt.test.ts fake-lake test (above). Load: 9.88 12.55 11.52 at full-check start, 8.36 9.47 10.42 at end.
- Deviations: scope amendment `vitest.config.ts` (§6.3, above); plan commit 3234a6d9 adds the V8 edge T-FLOW-28 -> T-FLOW-27.
- Open: none. Next: reviewer: re-run `tests/vitest-projects.test.ts`, the test file in the spawning project, and the full check on the rebased tree.

### 2026-11-30T02:45Z · wf7-rev-T-FLOW-27 · review → done (approved)
- Reviewed: tip d4731d6d, already on main 3234a6d9 (merge-base = main; no rebase needed), from the task worktree. Tracker diff on the branch is empty. `git diff --stat main...HEAD`: only `touches` paths and this file. F2 diff: one `SPAWNING_TESTS` line in `vitest.config.ts` (the list is not sorted, so placement next to `callee-option-unwrap.test.ts` is fine); `expr.ts` and the test unchanged since the last review.
- Deviations judged: 1. `vitest.config.ts` scope amendment (§6.3): required by F2, justified. 2. Plan commit 3234a6d9 (T-FLOW-28 `depends_on` gains T-FLOW-27, `.tasks/TRACKER.md` regenerated): the ordering edge the F2 finding asked for; T-FLOW-28 is `claimed` (not in-progress, as F2 said), edge on a claimed task is accepted by `check-plan.mjs` (526 valid; the V9 active-overlap warning remains, ordered by the edge). Accepted.
- Re-run (reviewer): `pnpm vitest run tests/vitest-projects.test.ts` -> 0, 7 passed. `pnpm vitest run --project spawning packages/translate/test/omitted-optional-argument.test.ts` -> 0, 5 passed; `--project unit` on that file finds no test file (excluded). `pnpm vitest run packages/translate` -> 0, 89 files, 1041 passed. `gen-tsir-goldens --check` -> 0, `gen-corpus-lean --check` -> 0.
- Mutations (private scratch script, files restored, `git status` clean): F2 entry removed from `SPAWNING_TESTS` -> killed ("(d) a test file outside the list must not reach a child-process API"). R4 (`const fn = resolved`) -> killed (rows + shape). Padding removed (`omitted = []`) -> killed (rows, shape, refusal: 3 failed). 0 survivors.
- Cheap gates: `pnpm typecheck:packages` -> 0; `node scripts/check-front-hygiene.mjs` -> 0 (ok); `node scripts/check-plan.mjs` -> 0 (526 valid, 3 warnings: 2 branch-stale trackers, V9 overlap T-FLOW-27/T-FLOW-28 ordered by the edge).
- R4 duty: no regenerated artifact in `touches`; goldens and corpus byte-identical: no-op.
- Full `pnpm check` (tree d4731d6d = main 3234a6d9 + branch) -> exit 1; every step `ok` except `vitest`: 4 failed / 10866 passed (320 files): the 3 KNOWN `evaluate-decision.differential` (baseline) and `packages/cli/test/oracle-build.test.ts` "processProgramOracleAsync (SIGTERM ignored ...)" (fake lake `--version` came back empty: the known load flake) -> re-run alone `pnpm vitest run packages/cli/test/oracle-build.test.ts` -> 0, 22 passed (load 4.66 7.62 9.26). `tests/vitest-projects.test.ts` passed in the full run.
- Baseline-only: yes (after the documented single re-run of the oracle-build load flake).
- Load: 11.85 10.14 10.39 at full-check start; 4.78 7.75 9.32 at end.
- Main moved after the full run (b2789611: plan-only, one `.plan` task file, T-P5-05). Rebased onto it; re-ran what it can affect: `node scripts/check-plan.mjs` -> 0 (526 valid). No code, test or generator input changed.
