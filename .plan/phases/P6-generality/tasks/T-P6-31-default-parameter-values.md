---
id: T-P6-31
title: "Default parameter values (`function f(x: T = e)`) lower to an optional parameter whose `undefined` is replaced by `e`, evaluated at call time, instead of TSL-E230"
phase: P6
lane: front
status: done
owner: wf54-impl-T-P6-31
claimed_at: 2026-12-13T08:12:37Z
size: M
priority: normal
depends_on: [T-P6-02]
human_gate: null
touches:
  - "packages/front/src/lower/**"
  - "packages/front/test/default-parameter-values.test.ts"
  - "packages/front/test/fixtures/default-parameter-values/**"
  - "packages/front/test/lower-module.test.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/translate/src/**"
  - "packages/translate/test/default-parameter-values.test.ts"
  - "packages/translate/test/fixtures/default-parameter-values/**"
  - "packages/translate/test/omitted-optional-argument.test.ts"
  - "packages/front/src/types.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/null-undef.test.ts"
  - "packages/front/test/rest-params.test.ts"
  - "packages/front/test/numeric-literal-range.test.ts"
  - "packages/front/test/fixtures/numeric-literal-range/input.ts"
  - "packages/translate/test/null-undef.test.ts"
  - "packages/translate/test/mutation-stmt-pure.test.ts"
  - ".reports/tsl/census/qadi.json"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-307
---

# T-P6-31 — Default parameter values

> **Status:** `review` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md)
> **Filed by:** wf17-plan-H14 (H-14 plan change 11), from the panel's extraction of the D-13 candidates: `TSL-E230` *parameter `<name>` has a default value* is @formkit/tempo's most frequent refusal (34 declarations) and blocks @std/semver's core (`checkIdentifier`, `compareIdentifier` in `_shared.ts` take `v1: ReadonlyArray<string | number> = []`). T-P6-19 left parameter defaults out of scope.
> **Unblocks:** [T-P6-03a](T-P6-03a-generality-proofs-a.md), [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

A parameter with a default value is lowered as an optional parameter of type `T | undefined` at the call boundary, and its body binding is `arg === undefined ? e : arg`, with `e` evaluated at call time (each call, after the preceding parameters are bound, ECMA-262 §10.2.11), so later defaults may read earlier parameters.

## Why

Default values are ordinary TypeScript. The census refuses the whole declaration (`TSL-E230`), so the functions that the pre-registered @std/semver properties are about (D-13 §6) cannot extract.

## Read first

- `packages/front/src/lower/` (the parameter lowering and the `TSL-E230` site; the T-CHK-25 rest-parameter work for the pattern), spec 008 row `TSL-E230`
- T-P0-37 (the `null`/`undefined` rules: only `undefined` triggers a default, `null` does not)

## Deliverables

- the lowering for declarations, lambdas and methods already extracted; tests including a Node agreement test (`f()`, `f(undefined)`, `f(null)`, a default reading an earlier parameter, a default with a side effect evaluated per call); the narrowed spec 008 row; the regenerated census

## Instructions

1. A default whose expression is refused keeps the declaration refused, with that expression's own code and span.
2. A call site that omits the argument passes `undefined` explicitly in TSIR, so the translator needs no new calling convention (state in the handoff if one was needed).
3. Destructuring parameters with defaults stay out of scope (T-P6-19 owns patterns).

## Acceptance criteria

- [x] the Node agreement test passes, and `null` does not trigger the default — `pnpm vitest run packages/front/test/<the new test>` → exit 0
- [x] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the moved declarations per library
- [x] if spec 008 changes: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, with a CCR reserved at claim (PROTOCOL §8)
- [x] `pnpm check` exits 0 on the branch (reviewer, §9 step 5, or the merge train §9.1): train wf54-train-9; and PROTOCOL §7 Definition of Done is satisfied
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- The default is evaluated per call, never once at definition (`= []` is a fresh array each call: ownership must treat it as owned by the callee).
- Under `exactOptionalPropertyTypes` off, nothing about parameters changes; clause (e) concerns properties, not parameters.

## Out of scope

- Type-parameter defaults (T-CHK-14), destructuring parameters (T-P6-19)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/default-parameter-values.test.ts`, `packages/front/test/fixtures/default-parameter-values/**`, `packages/front/test/lower-module.test.ts`, `packages/front/test/lower-expr.test.ts`; `packages/translate/test/**` → `packages/translate/test/default-parameter-values.test.ts`, `packages/translate/test/fixtures/default-parameter-values/**`, `packages/translate/test/omitted-optional-argument.test.ts`

### 2026-12-13T11:05Z · wf54-impl-T-P6-31 · in-progress → review
- Did: a parameter with a default value (declaration, lambda, method, function expression) lowers to a parameter of the signature's type `T | undefined` under a synthesized id `l:x'` and a head binding `let x := x' ?? e`, in parameter order (`packages/front/src/lower/default-params.ts`, wired in `module.ts` `lowerFunctionLikeBound` and `expr.ts` `lowerLambda`; `refuseDefaultParameter` removed). `??` over an `option` whose only absent value is `undefined` tests exactly `x' === undefined`; `e` is lowered once with only the earlier parameters in scope and evaluated per call only when selected; `null` never selects it (a null-admitting parameter is `T | null | undefined` at the call: `TSL-E123` from the mapper). The binding is `mutable` when the body assigns it. A lambda's expression body becomes `[lets…, return e]`; a lambda's writes to a defaulted binding are refused like a parameter's (`TSL-E230`). Body type: `T`, or `T | undefined` when the initializer's TSIR type may be `undefined`.
- Instruction 2 (calling convention): no new convention was needed. An omitted argument is NOT made explicit in TSIR by the front; the existing T-FLOW-27 padding (`none` from the callee's signature, as for `x?: T`) covers it, and an explicit `undefined` is `none` (`translate` test rows `incOmit`, `incUndefined`, `pairNone`, `localDefault`). Deviation from the wording "the front passes `undefined` explicitly", justified: one convention for optional and defaulted parameters, no translator change for calls.
- Two changes outside the parameter lowering the Goal needed (found by the tests/census, both inside the amended touches):
  1. `packages/front/src/types.ts` `mapSignature`: a fixed parameter's type is now `parameterType(signature, index)` (`getTypeOfParameter`, which adds `undefined` for an initializer) instead of the symbol type (the `T` the body reads). Without it a defaulted function's `fn` type (`const scale = (a, k = 2) => …`, a local lambda `f`, a function passed as a value) said `(num, num)` while the definition takes `Option num`. The pinned `typeOfSymbol` line (lower-panic NAMED_KILLS) is kept and still read first; a rest parameter keeps its symbol (list) type.
  2. `packages/translate/src/stmt.ts` `unreachableEnd`: a `T | undefined` result whose end is reachable now ends in `pure none` (JS returns `undefined`). Pre-existing translator bug: such a body (ending in `if (…) return …`) was reported `emitted` while Lean rejected it ("`do` element has monadic result type Unit"). The census exposed it: `@std/semver` `difference` extracts once `compareIdentifier`'s defaults lower, and that one Lean error dropped std-semver's whole build to 0/89 end to end. `T | null` keeps the model failure (TS2366 makes its end unreachable).
- §6.3 touches amendment (paths added, with reason): `packages/front/src/types.ts` (item 1); `packages/translate/test/mutation-stmt-pure.test.ts` (it pinned "nothing for an option" in `unreachableEnd`); `packages/front/test/null-undef.test.ts`, `packages/front/test/rest-params.test.ts`, `packages/front/test/numeric-literal-range.test.ts` + `packages/front/test/fixtures/numeric-literal-range/input.ts`, `packages/translate/test/null-undef.test.ts` (each asserted the old `TSL-E230` default refusal: `defaultParam`/`lambdaDefault`/`defaultRest` now extract, `nullDefault`/`bothDefault` are `TSL-E123`, `olderDefault` is renamed `refusedDefault` since its only remaining cause is the literal `TSL-E218`; `lambdaDefault`'s `map` is the opaque external `Array#map` because its callback takes `i: number | undefined`, so the translate null-undef Lean probe leaves it out); `packages/front/test/lower-panic.test.ts` (one `FIXTURES` entry `default-parameter-values`, so the new `certain` reads are swept and reached); `.reports/tsl/census/qadi.json` (check-step 71 replay: six qadi declarations move from `TSL-E230` to their next cause, counts unchanged 69/986). §3.4 check: no claimed/in-progress/review task lists any of them. NOTE for the reviewer/orchestrator: `T-P2-121` (status `blocked`, owner wf57-impl-T-P2-121) lists `lower-panic.test.ts`, `null-undef.test.ts`, `rest-params.test.ts`, `numeric-literal-range.test.ts` in its touches; `blocked` is not an active status for §3.4/V9, and its branch edits only the setup hunks of those files (describe/beforeEach, UNREACHED), mine only assertion hunks and the FIXTURES array, so a rebase should be textual-conflict free, but whoever merges second must re-run those four files.
- Moved declarations (census, `node scripts/tsl-census.mjs --corpus generality`): std-semver: `_shared.ts#checkIdentifier` E230 → extracted (translator `TSL-E500`: the `&&` of a `number`/`boolean` union in an `if`, unrelated), `_shared.ts#compareIdentifier` E230 → extracted, `difference.ts#difference` E217 → extracted, `increment.ts#bumpPrereleaseNumber` E230 → E313, `increment.ts#bumpPrerelease` E230 → E217, `increment.ts#increment` E230 → E217; tempo: `common.ts#minsToOffset` E230 → extracted, `common.ts#secsToOffset` E230 → extracted, `common.ts#validOffset` E230 → E213, `diffRound.ts#diffRound` E230 → E213, `range.ts#range` E230 → E219; zod and compare-versions: none. TSL-C3 (H-15): 55/524 (10.50 %) → 59/524 (11.26 %); std-semver 25/89 → 27/89, tempo 12/148 → 14/148, zod 18/287 unchanged. qadi front census (check-step 71): `EvaluationId.ts#evaluationIdSequential` → E402, `Obligation.ts#obligation` → E214, `Ports.ts#fixturePortsLayer` → E101, `Ports.ts#portsLayer` → E402, `Walk.ts#allow`/`#deny` → E118.
- Acceptance:
  - `npx vitest run packages/front/test/default-parameter-values.test.ts` → exit 0, 13 passed (Node: `inc(3)`/`inc(3, undefined)` 4, `inc(3, null)` 3, `nullable(null)` true; per-call `seed`, throwing default only when omitted; TSIR shape; refusals); the Lean half `npx vitest run packages/translate/test/default-parameter-values.test.ts` → exit 0, 4 passed (every probe extracted and emitted; 100+ `#guard` rows agree with Node in real Lean; control guard rejected)
  - `node scripts/tsl-census.mjs --corpus generality` → exit 0; `--check` → exit 0 (moved declarations above)
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (CCR-EL-307 reserved at claim; spec 008 rev 1.77 narrows the `TSL-E230` row, drops "a parameter default `TSL-E230`" from `TSL-E218`'s older causes; spec/README rev 1.307)
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception: no `scripts/**`, `package.json`, lockfile, `lakefile.toml`, `lean-toolchain`, `schema.ts`; `vitest.config.ts` change is one `SPAWNING_TESTS` entry)
  - check-step 88: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh` → exit 0
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 688 tasks valid (1 warning: stale tracker, by design on a branch); `npx vitest run tests/vitest-projects.test.ts packages/translate/test/default-parameter-values.test.ts` → exit 0 (SPAWNING classification of the new Lean test).
- Pre-review gate: `npx vitest run packages/front` → exit 0, 135 files / 8233 tests; `npx vitest run packages/translate` → exit 0, 176 files / 3193 tests (load 8-19); check-steps one at a time with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`: 71-census-freshness 0 (after regenerating qadi.json), 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0, 75-lake-corpus 0, 70-front-hygiene 0, 88-census-generality-fresh 0, 12-fixture-types 0, 77-regeneration 0, 84-translate-imports 0, 85-extract-callers 0.
- Implementer mutations (each applied alone, `.tmp/mut.py`; killing test):
  - drop the not-`T | undefined` refusal → front `what stays refused` (unknownDefault)
  - drop the refused-initializer return → front `what stays refused` (badDefault E214)
  - body type always `T` / always `T | undefined` → front `an initializer that may be undefined…` / `the parameter is T | undefined…`
  - `mutable` never / always → front `a reassigned defaulted parameter…` / `the parameter is T | undefined…`
  - bindings not prepended → front (6 tests)
  - lambda defaulted binding left out of the write check → front `what stays refused` (lambdaWrite)
  - lambda expression body kept → front (several)
  - `mapSignature` uses the symbol type → front `a lambda: …` (fn type `[Option num]`); rest/fixed choice inverted → `rest-params.test.ts` (3)
  - `unreachableEnd` option branch removed → `mutation-stmt-pure` + translate Lean agreement (`above`); applied to every option → `mutation-stmt-pure` (`T | null`)
  - declaration / lambda position counting `this` → front `a this parameter is skipped…`
  - declaration defaults refused again → front (several); boundary type = body type → front (3); binding init without `??` → front + translate
  - survivors, argued equivalent: removing `if (declared === undefined) return refuseExpr(…)` (default-params.ts) and `if (atCall === undefined) return typeDiagnostic(…)` (types.ts) survive `lower-panic.test.ts`, also with `PANIC_SITE=src/lower/default-params.ts:48 PANIC_SITE_ALL=1 PANIC_SAMPLES=100000 PANIC_STATIC=0 PANIC_FIXTURES=default-parameter-values`. Both values are `undefined` only under a checker panic (a lambda or a non-overloaded function has exactly one signature; overloads are refused before lowering; `parameterType` of an in-range index is defined), and without the guard `mapType(undefined)` throws inside the declaration's lowering, which is contained as a `TSL-E241` refusal: a refusal either way, never an acceptance (the code changes from E230/E116 to E241).
- `git diff --stat main...HEAD`: 26 files, all inside the amended touches (vitest.config.ts: one SPAWNING_TESTS entry); no tracker edits on the branch.
- Deterministic: the generality census `--check` reproduces it byte for byte; check-step 71 replays qadi.json.
- Open: none. Not done here (out of scope, noted): `checkIdentifier`'s translator `TSL-E500` (`&&` on a number/boolean union), and a callback with a defaulted parameter passed to a built-in (`xs.map((x, i = 1) => …)`) takes the opaque external rather than the catalogue form.

### 2026-12-13T11:10Z · wf54-rev-T-P6-31 · review → in-progress (changes requested)
- Reviewed against Deliverables / Out of scope / Pitfalls / §7 from the worktree at b2bc94c45 (not rebased; main moved 7 commits, only T-P4-23 test files, no overlap). Tracker diff vs main: empty. Diff stays inside the amended touches (vitest.config.ts: one `SPAWNING_TESTS` entry). Deviations 1 (T-FLOW-27 padding instead of explicit `undefined`), 2 (§6.3 amendment), 3 (T-P2-121 is `blocked`, not active) and 4 (`unreachableEnd` `pure none`, consistent with the backward path's existing `pure (none, post)`) accepted.
- Acceptance re-run (reviewer, load 8-13): `npx vitest run packages/front/test/default-parameter-values.test.ts` → exit 0, 13 passed; `npx vitest run packages/translate/test/default-parameter-values.test.ts` → exit 0, 4 passed; `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; `check-registries && check-links && check-ccr` → exit 0 (303 registered/cited); `node scripts/check-plan.mjs` → 688 valid (stale-tracker warning, by design). Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok.
- Independent probes (throwaway, reverted): Lean-agreement rows added for a default reading a captured outer local that the lambda body shadows, an object default built from a capture, two lambda defaults the second reading the first, three chained declaration defaults, `x: number | undefined = undefined` → all agree with Node. Ownership probes (a lambda default capturing a local array/object, then `push` / `o.n = …` locally or through a returned closure) → all refused E313/E314, as their non-default controls. Generators with defaults → E238; async defaults throw into the promise in both JS and the model.
- Reviewer mutations: binding init = `e` (default always taken) → killed by the translate Lean agreement test; `initAdmitsUndefined` without the `init.type.k === "undef"` half → SURVIVED both new test files (see F2).
- Findings (fix all, then re-request review):
  - [ ] **F1 (correctness, IR invariant):** `lowerLambda` (`packages/front/src/lower/expr.ts`) computes `captures` with `collectCaptures(view.body, ctx)`, i.e. over the source body only. A local of the enclosing scope that a lambda reads only in a parameter default is now read by the lowered body (the prepended `let k := k' ?? n`) but missing from `captures`. Reproduced on the committed fixture: `localBlockDefault`'s `(k: number = n) => { … }` lowers with `captures: []` (while `localDefault`, whose body also names `n`, has `["l:n"]`). `captures` feeds `value-sources.ts` (the lambda's `captured` sources → `valueRoots` held roots), `ownership/local.ts` ("a closure's captures escape at its creation"), `ownership/params.ts`, `receiver-mutation.ts` (`bad` set, `usesOk`) and `tsir-scope.ts`. My probes found no wrong acceptance today (other walks over the lowered body happen to cover it), but the field is soundness-bearing and wrong. Fix: collect captures over the parameter initializers as well (e.g. over each `parameter.initializer` in addition to `view.body`, keeping order and de-duplication), and pin it with a front test asserting `localBlockDefault`'s lambda has `captures: ["l:n"]` (plus one ownership probe where the only reference to the outer local is in the default, e.g. a closure returned from a function whose default captures a parameter, checked for escape like its non-default control).
  - [ ] **F2 (test gap, mutation survivor):** in `default-params.ts`, `const initAdmitsUndefined = init.type.k === "option" || init.type.k === "undef"` — deleting the `|| init.type.k === "undef"` half survives `packages/front/test/default-parameter-values.test.ts` and `packages/translate/test/default-parameter-values.test.ts`. Reachable: `x: number | undefined = undefined` (the mutant makes the body type `num` and the declaration then fails translation). Add that probe (a front assertion that the binding type is `T | undefined`, and a Lean agreement row, e.g. `revUndef(x: number | undefined = undefined): number { return x ?? 7 }` called with `none`, `some n` and from an omitting caller; all three agree with Node on the current code).
- Not run (change request): rebase, R4, pre-merge gate, full gate.

### 2026-12-13T10:33Z · wf54-impl-T-P6-31 · in-progress → review (review F1, F2 fixed)
- F1 fixed: `lowerLambda` (`packages/front/src/lower/expr.ts`) builds `captures` over the parameter initializers first (in parameter order, each visited from the initializer node itself, so a bare `(k: number = n)` counts), then the body, de-duplicated (`collectCaptures(initializers, body, ctx)`). `localBlockDefault`'s lambda now has `captures: ["l:n"]`. New fixture `localOrderDefault(a, b)` (`(k = b) => a * 10 + b + k`) pins order and de-duplication: `["l:b", "l:a"]`; Lean agreement rows added for it (3 rows).
- F1 ownership probe: `refused.ts` `captureOnlyInDefault` (a local array read ONLY in a lambda default, `xs.push` after the closure is created) vs its control `captureInBody` (the body reads it): both `TSL-E313`, asserted equal. As the reviewer observed, the probe also passes with the captures fix reverted (another walk over the lowered lambda body covers it today); it pins the behaviour, and the captures invariant itself is pinned by the front test below.
- Found, NOT fixed (pre-existing, reported for filing): `collectCaptures` visits the body by its children only, so a bare-identifier expression body (`() => snd`) has `captures: []`. Visiting the body root too (tried) fixes it and changes exactly one committed artifact, `packages/tsir/test/fixtures/effect-adapter/packages__front__test__fixtures__effect-adapter__rows.tsir.json` (`orElseRow`'s `() => snd` gains `"l:snd"`); TSIR goldens (72), assumptions (73), both censuses (71, 88) unchanged. Adding that file to touches fails `check-plan` V10 (`T-BLT-22` touches `packages/tsir/test/fixtures/effect-adapter/**`), so it is left out of this task; the doc comment of `collectCaptures` says so. Recommend the orchestrator file it (front, captures invariant; one golden regeneration via `TSL_UPDATE_EFFECT_GOLDENS=1 npx vitest run packages/front/test/effect-adapter-golden.test.ts`, ordered after T-BLT-22).
- F2 fixed: fixture `revUndef(x: number | undefined = undefined): number { return x ?? 7 }` + caller `revUndefOmit()`. Front test `an initializer that IS undefined (TSIR undef) …`: parameter and binding both `option num`, fallback typed `undef`. Lean agreement rows: `revUndef(none)`, `revUndef(some n)` for n in 3, 0, -7, `revUndefOmit()`: all agree with Node.
- Mutations (each alone, restored; killing test):
  - `initAdmitsUndefined` without `|| init.type.k === "undef"` → front `an initializer that IS undefined …`; and translate `every declaration … extracted and emitted` + `every row agrees with Node …` (Lean: unknown identifier `revUndef`)
  - captures over the body only (F1 reverted) → front `a lambda captures the enclosing locals its defaults read, before the body's, each once`
  - initializers visited by their children only → same test (the bare `n`)
  - initializers visited after the body → same test (`["l:a", "l:b"]`)
  - de-duplication removed → same test (`["l:b", "l:a", "l:b"]`)
- Commands (load 7-13):
  - `npx vitest run packages/front/test/default-parameter-values.test.ts packages/translate/test/default-parameter-values.test.ts packages/front/test/effect-adapter-golden.test.ts` → exit 0, 21 passed (front 15, translate 4, golden 2)
  - pre-review gate: `npx vitest run packages/front` → exit 0, 135 files / 8235 tests; `npx vitest run packages/translate` → exit 0, 176 files / 3193 tests
  - check-steps, one at a time, `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`: 71-census-freshness 0, 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0, 75-lake-corpus 0, 88-census-generality-fresh 0, 70-front-hygiene 0
  - cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 688 tasks valid (1 warning: stale tracker, by design on a branch); `node scripts/tsl-census.mjs --corpus generality --check` → exit 0
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception)
- Touches: unchanged (all edits inside `packages/front/src/lower/**`, the two default-parameter-values test files and the front fixture dir). No tracker edits.
- Open: the bare-identifier body capture gap above (pre-existing, to file).

### 2026-12-13T10:50Z · wf54-rev-T-P6-31 · review (approved (train))
- Re-review of 344762e63 (F1, F2), then rebased onto `main` be8948961 (main had moved: T-P2-144 `packages/front/src/origin.ts`, `registry/index.ts`, T-P4-23 test files, a plan note; no textual overlap). Tracker diff vs main: empty. `git diff --stat main...HEAD`: 26 files, all inside touches (`vitest.config.ts`: one `SPAWNING_TESTS` entry only, no §7 exception (a)/(b)). Merge train applies (normal priority, not an exit task).
- F1 verified: `lowerLambda` collects captures over the parameter initializers (each from the initializer node, in parameter order), then the body's children, de-duplicated. Throwaway probe (reverted): `(j = c, k = b, m = a) => j + k + m` → captures `["l:c","l:b","l:a"]`; `(j = a, k = j) => …` → `["l:a"]` (the lambda's own earlier parameter is not a capture). `lateCapturedWrite` walks the whole lambda node, so initializers were already covered there. F1 ownership probe `captureOnlyInDefault` is non-discriminating today, as both the implementer and the previous review state; the captures field is pinned by the front test.
- F2 verified: `revUndef` front assertion (param + binding `option num`, fallback `undef`) and Lean rows present.
- Deviation (pre-existing bare-identifier body capture gap, `() => snd`, left out because its golden is T-BLT-22's touch): accepted; it predates this task and is documented in the `collectCaptures` comment. To be filed by the orchestrator (front captures rule + effect-adapter golden regeneration, after T-BLT-22).
- Acceptance re-run (reviewer): `npx vitest run packages/front/test/default-parameter-values.test.ts packages/translate/test/default-parameter-values.test.ts` → exit 0, 19 passed; `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; `check-registries && check-links && check-ccr` → exit 0 (303 registered/cited).
- Reviewer mutations (independent, each reverted): initializers of the first parameter only (`view.parameters.slice(0, 1)`) → SURVIVED `default-parameter-values.test.ts` (every fixture lambda with a capturing default has one parameter); reachable (the 3-default probe above would lose `l:b`, `l:a`), but no observable acceptance change today (captures-only, as F1's review found) and the implementation is correct on the probe. Recorded as a nit for the filing above (add a multi-parameter capture row there), not a bounce.
- R4: `.reports/tsl/census/generality/**` regenerated on the rebased tree (`node scripts/tsl-census.mjs --corpus generality`) → byte-identical, nothing to commit. No TSIR golden / Lean corpus / digest listed.
- Pre-merge gate (rebased tree, load 6-14): `npx vitest run packages/front` → exit 0, 136 files / 8237 tests; `npx vitest run packages/translate` → exit 0, 176 files / 3193 tests; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one at a time: 71-census-freshness 0, 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0, 75-lake-corpus 0, 88-census-generality-fresh 0, 70-front-hygiene 0.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 688 tasks valid (stale-tracker warning, by design on a branch); `npx vitest run tests/vitest-projects.test.ts` → 7 passed.
- `pnpm check` exits 0: left to the merge train (§9.1); baseline-only: n/a (not run by the reviewer).
- Note for the merger: T-P2-121 (`blocked`) lists four of this task's test files; whoever merges second re-runs them (see the implementer's note).
- train: ready

### 2026-12-13T11:28Z · wf54-train-9 (merge train, §9.1) · review → done
- Train wf54-train-9 (board `.git/tsl-train`, main `be8948961`, this branch `d51d151b0`): the only carried task; handoff ended `train: ready` (verified). Stack in detached worktree `../tsl-train-wf54-9`: the branch was already on `main` `be8948961`, fast-forwarded cleanly. R4 (the task lists `.reports/tsl/census/generality/**`): `node scripts/tsl-census.mjs --corpus generality` on the stack top → byte-identical, nothing to commit. No TSIR golden / Lean corpus / digest listed.
- full gate: train wf54-train-9, `pnpm check` exit 0 on `d51d151b0` ("run-check: all steps passed"), baseline-only: vitest 16,137 passed of 16,140, the only failures the 3 KNOWN-FAILURE `evaluate-decision.differential` tests (ratchet). Load 10 to 38 during the run.
- Main moved during the gate (`be8948961` → `6413e338e`, T-P4-22: `scripts/run-check.mjs`, `scripts/lib/*`, `scripts/check-steps/65-mutation.mjs`, `tests/{run-check,mutation-*}.test.ts`, `vitest.config.ts`, `.github/workflows/check.yml`; no package this task touches). §9 step 3 rule: stack rebased onto `6413e338e` cleanly (vitest.config.ts: this task's one `SPAWNING_TESTS` entry, no conflict), top `14a9d01c8`; re-ran what the new commits can affect: `pnpm typecheck:packages` → exit 0; `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; `node scripts/check-plan.mjs` → 688 valid (stale-tracker warning, by design); `npx vitest run tests/run-check.test.ts tests/mutation-equivalents.test.ts tests/mutation-gate.test.ts tests/mutation-ledger.test.ts tests/vitest-projects.test.ts packages/front/test/default-parameter-values.test.ts packages/translate/test/default-parameter-values.test.ts` → exit 0, 7 files / 196 tests (load 8 to 16).
- Ticked "`pnpm check` exits 0" from that run; status done. Merged by the train with `--ff-only`.
