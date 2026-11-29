---
id: T-FLOW-30
title: "Exactness judges a lambda's returned values at a widening function site (a fresh exact literal returned by a map/flatMap callback is accepted)"
phase: FLOW
lane: front
status: done
owner: wf3-impl-T-FLOW-30
claimed_at: "2026-11-29T13:27:04Z"
size: M
priority: normal
depends_on: [T-FLOW-21, T-CHK-25, T-BLT-24]
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/fixtures/ownership-exact/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02]
findings: [C01.24]
fulfils: []
relates: [T-FLOW-21, T-FLOW-04, T-FLOW-05]
---

# T-FLOW-30 — a lambda is judged by what it returns

> **Filed 2026-10-11 under PROTOCOL §6.5** (`[impl-flow21]`) from the T-FLOW-21 implementation. Pre-existing on main (the `map` case), sound (a refusal), a completeness gap. Ordered after T-FLOW-21 (same files, V8).

## Goal
A callback whose RETURNED values are exact (a fresh object literal, a spread over an exact base, an exact local) and which lands in a function type whose result is wider than the callback's own (`rs.map<NotedRule>((r) => ({ condition: r.condition, effect: r.effect }))`, `rs.flatMap<NotedRule>((r) => [{ condition: r.condition, effect: r.effect }])`) is accepted, because the translation fills the absent optional field with `none` and no excess own key can supply it. Today the widening check at the lambda's function site (`missingOnWidening` reaches `(result).note`) asks `flowExact` about the LAMBDA expression, which is never exact (`flowExact`'s default case), so every widening through a callback result is refused, exact or not.

## Why
Reproduced 2026-10-11 on the T-FLOW-21 branch (`extractProgram` over `packages/front/test/fixtures/ownership-exact/input.ts`): `fmMapExact` (`rs.map<NotedRule>((r) => ({ condition: r.condition, effect: r.effect }))`) and `fmExactNoted` (the `flatMap` analogue) are refused TSL-E305 "widening of a lambda expression to (Rule, number, Rule[]) => NotedRule reads `(result).note` ..."; `fmMapWiden` (`(r) => r`) must stay refused (a `Rule` parameter value may carry a `note`). The refusal is sound. It is also the only way to land an exact record in a wider element through a library callback: the workaround is a named function returning `NotedRule`.

## Findings addressed
- **C01.24** (new, `.tasks/FINDINGS.md`): closed by judging the lambda's returned values.

## Decision
- **D-02 Decision 6 / R-Exact:** exactness is a property of the value that lands in a place. For a lambda landing at a `fn` site, the values that reach the callback's result are its returns (an expression body, each `return` of a block body); the result slot's target is the calling type's result. The verdict for each returned value is the existing `flowExact` over it, with the result target (for `flatMap`, the array arm's element, or the element itself).

## Read first
- `packages/front/src/ownership/exact.ts`: the site loop (`missingOnWidening` then `flowExact(site.value, ...)`), `flowExact`'s kind switch, `identitySources` (a lambda is not followed today); `packages/tsir/src/builtins/flow-facts.ts` (`flattenedResult`, T-FLOW-21: the calling type of a `flatMap` callback).
- T-FLOW-21 handoff (the fixtures `fmMapExact`, `fmExactNoted`, `fmMapWiden`, `fmArray`).

## Deliverables
- A `lambda` case in `flowExact` (or in the site loop) that is exact only when every returned value is exact at the corresponding part of the target `fn`'s result, including the `path` (`(result).[]`) for an array result; a block body judged over all its returns; a lambda that returns a parameter, a field read, a call to a library or an unknown origin stays refused.
- Fixtures and rows in `ownership-exact.test.ts`: the two accepted shapes above (extracted, and the translator output agrees with Node on a record with and without `note`), the controls that stay refused (`(r) => r`, `(r) => ({ ...r })` into a wider record, a block body with one inexact return, a conditional with one inexact arm).

## Instructions
1. Reproduce; red first.
2. Implement; mutations (judge only the first return, judge the body not the returns, accept any lambda, drop the array path): each fails a named test.
3. `ownership-exact.test.ts`, translate flow tests, five generators `--check`, census `cmp` against clean main.

## Tests replaced (deleted / moved)
- **New at the interface:** the accepted shapes and the stay-refused controls.
- **Deleted:** none. **Kept unchanged:** T-FLOW-21's refusals `fmArray`, `fmOthers`, `fmElement`, `fmMapWiden`.

## Acceptance criteria
- [x] `fmMapExact` and `fmExactNoted` are extracted and translated; Node and real Lean agree on records with and without `note`.
- [x] The stay-refused controls are still TSL-E305.
- [x] Mutations as in step 2 each fail a named test.
- [x] Cheap gate and generators `--check` exit 0; census `cmp` identical or every change justified per declaration.

## Pitfalls
- A lambda parameter is an unknown origin: `(r) => r` is never exact. A callback that returns a value it read from a captured array is refused for the same reason.
- Do not edit `packages/translate/**`: the conversion of the callback result already fills `none` (`etaFunction`).

## Out of scope
- Callbacks that are not lambdas (a named function reference lands as its declared type).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T09:58Z · claude-orchestrator · claimed → todo
- stale-claim released by claude-orchestrator: no branch `tsl/T-FLOW-30-*` and none 48 h after claimed_at (PROTOCOL §5); no worktree, no commits to recover.
- Plan edge added by claude-orchestrator: depends_on T-BLT-24 (V8: both touch packages/front/test/ownership-exact.test.ts; T-BLT-24 changes the expected code of nrExtSetConstructor).

### 2026-11-29T15:30Z · wf3-impl-T-FLOW-30 · in-progress → review
- Did: `lambdaReturnsExact` in `packages/front/src/ownership/exact.ts`, called from the site loop after the existing `flowExact(site.value, ...)` (D-02 Decision 6, R-Exact; C01.24). A lambda at a widening `fn` site is exact when (a) no parameter needs a widening (a parameter's value is the caller's: `(r: NotedRule) => ...` over `Rule[]` stays refused at `(param 1).note`), and (b) every returned value (an expression body; every `return` of a block body via `returnValues`, nested lambdas excluded) is `flowExact` at the lambda's OWN result type, in the deep reading when the result's gap is nested (`[].note` for a flatMap array arm). Red first (commit a6b226b0), then the implementation.
- Deviation 1 (keeps the Goal and D-02 Decision 6; for the reviewer): each return is judged at the lambda's own result type, not at "the result target" the Decision paragraph names. The conversion reads the missing field off the value after it landed at the lambda's own result, so that is the place whose key set matters: judged at the calling type's result, `rs.map<NotedRule>((r): Rule => { const n: NotedRule = { ..., note: "x" }; return n })` would be accepted while the translation drops and refills `note` with `none` and Node keeps "x" (fixture `lrMapNarrowed`, refused; mutation `judge-at-calling-result` fails it). For a fresh literal both readings agree. Which ctx (shallow/deep) follows the gap of `own result -> calling result`.
- Deviation 2 (a refusal kept, not a scope change): a `flatMap` callback whose own result is a declared reference (top level or under an option), `rs.flatMap<NotedRule>((r) => ({ ... }))` (`lrFlatElement`), stays TSL-E305: the translator classifies the arm without the type table (T-FLOW-31, which depends on this task, describes exactly this) and the emitted Lean does not elaborate (reproduced in the probe below: "Type mismatch ... Shape_condition_effect_note ... expected Record_Rule"). `unclassifiedSpreadArms` (keyed by the catalogue's `spread` callback fact via `builtinCallOf`, not by callee text) collects them; T-FLOW-31 should remove it and move `lrFlatElement` to the accepted rows.
- Acceptance:
  - [x] accepted: `pnpm vitest run packages/front/test/ownership-exact.test.ts` -> 559 passed; rows `fmMapExact`, `fmExactNoted`, `lrMapBlock`, `lrMapChoice`, `lrFlatBlock` extracted with no exactness finding. Node vs real Lean: a throwaway probe (not committed; `packages/translate/**` is out of touches) built from `packages/translate/test/flatmap-result.test.ts` with a fixture holding those five plus `lrMapWithNote` (a literal WITH `note`): 24 `#guard` rows over 0, 1 and 3 rules (and both `c` values) against fresh Node runs, `lean` exit 0 with no error; the emitted callbacks fill `note := none` (5 sites), the `lrMapWithNote` rows carry the note; the non-flattening stand-in control is rejected (2 passed). Probe files: /tmp/claude-1002/-home-yopu-Project-Perso-tslean/540e1bc2-431b-4713-9ed8-e31893399757/scratchpad/wf3-impl-T-FLOW-30/probe/ (the test needs `(... : TsLean.JsResult TsLean.TslValue _)` on the guard because `map` callbacks are total and generic in `ε`).
  - [x] stay refused (TSL-E305, "widening of a lambda expression to"): `fmMapWiden` (`(r) => r`), `lrMapSpread` (`({ ...r })`), `lrMapBlockMixed` / `lrMapBlockMixedFirst` (block, one inexact return last / first), `lrMapChoiceMixed` (conditional, one inexact arm), `lrMapCaptured` (read from a captured array), `lrMapLibrary` (`Object.assign(lit, r)`), `lrFlatMixed` (array literal with one inexact item), `lrMapNarrowed`, `lrMapParamWiden`, `lrFlatElement`; T-FLOW-21's `fmArray`, `fmOthers`, `fmElement`, `fmMapWiden` unchanged.
  - [x] mutations (script /tmp/claude-1002/-home-yopu-Project-Perso-tslean/540e1bc2-431b-4713-9ed8-e31893399757/scratchpad/wf3-impl-T-FLOW-30/mutate-T-FLOW-30.py, final tree): judge only the first return -> `lrMapBlockMixed` fails; only the last -> `lrMapBlockMixedFirst`; judge the body (the lambda) not the returns -> 5 accepted rows; accept any lambda -> 19 rows (`fmArray`, `fmMapWiden`, ...); drop the array path -> `fmExactNoted`, `lrFlatBlock`; always shallow -> `fmArray`, `lrFlatMixed` and 4 more; judge at the calling type's result -> `lrMapNarrowed`; skip the parameter check -> `lrMapParamWiden`; drop the flatMap-reference guard -> `lrFlatElement`. 9 run, 0 survivors.
  - [x] cheap gate: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (521 tasks valid, 2 warnings: stale trackers on a branch by design); `node --experimental-strip-types scripts/gen-{tsir-goldens,corpus-lean,lean-grids,lean-tokens,loop-examples}.mjs --check` all exit 0; `pnpm vitest run packages/translate/test/flow-conversions.test.ts packages/translate/test/library-callback-flows.test.ts packages/translate/test/flatmap-result.test.ts packages/front/test` -> 86 files, 5690 passed (load 18.3). Census: `node scripts/tsl-census.mjs` on this branch and on a clean detached worktree of the base 3862791a (`../tsl-T-FLOW-30-base`), both exit 0; `cmp` of the two `qadi.json` -> identical (committed `.reports/tsl/census/qadi.json` restored with `git checkout` in both).
- Full `pnpm check`: not run (§7: the diff touches no scripts/**, config, lockfile or schema.ts).
- Scope: `git diff --stat main...HEAD` lists only `packages/front/src/ownership/exact.ts`, `packages/front/test/ownership-exact.test.ts`, `packages/front/test/fixtures/ownership-exact/input.ts` and this task file; no tracker edit.
- Open: T-FLOW-31 removes `unclassifiedSpreadArms` once the translator classifies with the type table.

### 2026-11-29T14:07Z · wf3-rev-T-FLOW-30 · review → in-progress (changes requested)
- Reviewed head 1fd5e55d (base 3862791a). Scope: `git diff --stat main...HEAD` = exact.ts, ownership-exact.test.ts, fixtures/ownership-exact/input.ts, this file; tracker diff empty.
- Re-run (clean branch tree): `pnpm vitest run packages/front/test/ownership-exact.test.ts` -> 559 passed; translate `flow-conversions`, `library-callback-flows`, `flatmap-result` -> 27 passed; `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0 (2 stale-tracker warnings, by design); `gen-{tsir-goldens,corpus-lean,lean-grids,lean-tokens,loop-examples} --check` all 0; census `tsl-census.mjs` on the branch and with main's `exact.ts` -> `qadi.json` `cmp` identical.
- Node vs real Lean (own probe, not committed, under the reviewer's scratch dir `wf3-rev-T-FLOW-30/probe/`): `fmMapExact`, `fmExactNoted`, `lrMapBlock`, `lrMapChoice`, `lrFlatBlock`, `lrMapWithNote`, plus `aLocal` (exact local), `aFnGood` (same-program exact fn), `aNested` (nested gap `.r.note`), `aUserFn` (user higher-order fn), `gArrOpt` (flatMap array arm into an option element): 40 `#guard`s comparing `TslValue.toJson` of the result with Node's, `lean` exit 0; control (expected `note` forced present) fails.
- Soundness probes (front, all TSL-E305 as required): captured `let` reassigned, local spread / reassigned local in a block body, a same-program fn returning a spread, nested field read into a nested gap, `return r` inside switch / try-catch / finally / for-of / while, user HOF with `({ ...r })`, option arm `c ? r : undefined`, flatMap array of the parameter, captured object field, nested-lambda call, choice-valued local. `Object.assign` on a local: TSL-E313.
- Deviations: 1 (judge at the lambda's own result) accepted: sound and stricter; my `target-undefined` mutation also fails `lrMapNarrowed`. 2 (flatMap reference arm refused) accepted: T-FLOW-31 owns it. 3 (probe uncommitted) accepted: reproduced independently above.
- Mutations (reviewer script `rev-mutate-flow30.py`, 8 run): killed: `swap-param-direction` (`lrMapParamWiden`), `guard-any-call` (fmMapExact, lrMapBlock, lrMapChoice), `some-return` (lrMapBlockMixed, lrMapBlockMixedFirst), `target-undefined` (lrMapNarrowed). Survivors: `guard-no-option` (finding 1), `always-deep` (finding 2), `no-gap-means-accept` and `no-unalias` (equivalent: a result without gap means the site's gap came from a parameter, already refused; a lambda's type is a literal `fn`).
- Findings (checklist):
  - [ ] **1 (required).** The option branch of `unclassifiedSpreadArms` (`type.k === "option" && reference(type.some)`) is load-bearing and untested: with it removed all 559 tests pass, while `rs.flatMap<NotedRule | undefined>((r): Rule | undefined => ({ condition: r.condition, effect: r.effect }))` is then extracted and its emitted Lean does not elaborate ("Type mismatch { condition := ?, effect := ?, note := none } ... Shape_condition_effect_note ... but is expected to have type Record_Rule", reproduced in the reviewer probe). Add that shape as a stay-refused row (WIDENS_ELEMENT, pending T-FLOW-31) next to `lrFlatElement`, and show the mutation fails it.
  - [ ] **2 (recommended).** No accepted row needs the shallow reading (`gap.nested ? deep : shallow` -> always `deep` survives). Add an accepted row whose gap is top-level and whose returned literal holds a nested non-literal value of the same type on both sides (e.g. a record field read from the parameter), so the deep-everywhere mutation fails; or justify in the handoff why none exists.
  - [ ] **3 (nit).** The fixture section header in `fixtures/ownership-exact/input.ts` ("each at the calling type's result ...") and the accepted rows' test title/comment in `ownership-exact.test.ts` ("every returned value is exact at the calling type's result") contradict deviation 1 and the code (judged at the lambda's OWN result). Reword.
- Observation (pre-existing, not this task's to fix; suggest filing): a zero-parameter `map` callback emits Lean that does not elaborate: `rs.map<Rule>(() => base)` (no widening, so unaffected by this diff) declares the external's `p1 : JsResult ε α1` and passes `fun () => ...` ("Application type mismatch ... expected JsResult TslValue Record_Rule"). T-FLOW-30 newly admits `rs.map<NotedRule>(() => base)` (captured exact local) into the same loud failure.
- Full `pnpm check`: not run (outcome is changes requested, §9 step 5).

### 2026-11-29T15:25Z · wf3-impl-T-FLOW-30 · in-progress → review
- Did (review findings of wf3-rev-T-FLOW-30, all inside touches; `exact.ts` unchanged):
  - [x] **1.** New stay-refused row `lrFlatOptionElement` (`rs.flatMap<NotedRule | undefined>((r): Rule | undefined => ({ condition: r.condition, effect: r.effect }))`, WIDENS_ELEMENT, pending T-FLOW-31) next to `lrFlatElement` in `ownership-exact.test.ts` and the fixture. Mutation `guard-no-option` (`type.k === "ref" || (type.k === "option" && reference(type.some))` -> `type.k === "ref"`) fails exactly `lrFlatOptionElement` (1 failed | 560 passed).
  - [x] **2.** New accepted row `lrMapNestedRead` (`hs.map<NotedRuleBox>((h) => ({ r: h.r }))`, `RuleHolder { r: Rule }` into the new fixture type `NotedRuleBox { r: Rule; note?: string }`): the gap is top-level (`(result).note`) and the literal holds a nested field read of the same type `Rule` on both sides, so only the shallow reading accepts it. Mutation `always-deep` (`gap.nested ? deep : shallow` -> `deep`) fails exactly `lrMapNestedRead` (1 failed | 560 passed). Node vs real Lean for the new accepted row (throwaway probe, not committed, files removed from the worktree; copy under the scratch dir `wf3-impl-T-FLOW-30-fix/probe/`): `lrMapNestedRead` extracted with no code, emitted callback `({ r := x.r, note := none } : Record_NotedRuleBox)`, 3 `#guard`s over 0, 1 and 3 holders against fresh Node runs (Node's items have own keys exactly `["r"]`), `lean` exit 0 with no error; control (expected `note` forced to `some "x"`) rejected.
  - [x] **3.** Reworded the fixture section header (`fixtures/ownership-exact/input.ts`) and the accepted rows' comment and title (`ownership-exact.test.ts`): each return is judged at the lambda's OWN result type (deviation 1), deep only when the result's gap is nested; the stay-refused comment in the fixture likewise.
- Mutation script: scratch dir `wf3-impl-T-FLOW-30-fix/mutate-fix-T-FLOW-30.py` (restores `exact.ts` in `finally`; tree clean afterwards). The earlier 9 mutations are unaffected (no source change).
- Commands and results (load 15-38 during the runs):
  - `pnpm vitest run packages/front/test/ownership-exact.test.ts` -> 561 passed.
  - `pnpm vitest run packages/translate/test/flow-conversions.test.ts packages/translate/test/library-callback-flows.test.ts packages/translate/test/flatmap-result.test.ts packages/front/test` -> 86 files, 5692 passed.
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (521 tasks valid, 2 stale-tracker warnings, by design on a branch); `node --experimental-strip-types scripts/gen-{tsir-goldens,corpus-lean,lean-grids,lean-tokens,loop-examples}.mjs --check` all exit 0.
  - Census: `node scripts/tsl-census.mjs` on the previous head's tree (the two test files stashed) and on this tree, both exit 0; `cmp` of the two `qadi.json` -> identical (committed report restored with `git checkout`).
- Full `pnpm check`: not run (§7: the diff touches no scripts/**, config, lockfile or schema.ts).
- Scope: `git diff --stat main...HEAD` lists only `packages/front/src/ownership/exact.ts`, `packages/front/test/ownership-exact.test.ts`, `packages/front/test/fixtures/ownership-exact/input.ts` and this task file; no tracker edit.
- Open: the reviewer's observation (pre-existing on main, outside this task): a zero-parameter `map` callback (`rs.map<Rule>(() => base)`) emits Lean that does not elaborate (external declares `p1 : JsResult ε α1`, gets `fun () => ...`); T-FLOW-30 also admits `rs.map<NotedRule>(() => base)` into the same loud Lean error (not a silent miscompile). Not filed by this implementer (filing is a plan commit on `main`); recommended for filing as a translate-lane task.

### 2026-11-29T16:15Z · wf3-rev-T-FLOW-30 · review → done (approved)
- Re-review of the fix commit (f3660922, rebased f2a6afe5); `exact.ts` unchanged since the first review. Scope after rebase: `git diff --stat main...HEAD` = exact.ts, ownership-exact.test.ts, fixtures/ownership-exact/input.ts, this file; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty.
- Findings: 1 fixed (`lrFlatOptionElement`), 2 fixed (`lrMapNestedRead`), 3 fixed (comments now say "the lambda's own result type").
- Re-run: `pnpm vitest run packages/front/test/ownership-exact.test.ts` -> 561 passed.
- Mutations (reviewer script `rev2-mutate-flow30.py` in the reviewer scratch dir, `exact.ts` restored in `finally`, tree clean): `guard-no-option` -> 1 failed (`lrFlatOptionElement`); `always-deep` -> 1 failed (`lrMapNestedRead`); `always-shallow` -> 6 failed (fmArray, fmBlock, fmNested, fmTupleReceiver, lrFlatMixed, +1); `no-guard` (drop `unclassifiedArms`) -> 2 failed (lrFlatElement, lrFlatOptionElement); `first-return` -> 1 failed (lrMapBlockMixed). Survivor: `empty-returns-ok` (drop `returns.length > 0`): benign. A lambda with no return delivers no value to the result, so accepting it would be sound.
- Node vs real Lean, own probe for `lrMapNestedRead` (throwaway, removed from the worktree): emitted `({ r := x.r, note := none } : Record_NotedRuleBox)`, 3 `#guard`s over 0/1/3 holders against fresh Node runs, `lean` status 0; control (absent `note` forced to `some ""`) -> status 1.
- Cheap gate (pre-rebase branch): `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0 (521 valid, 2 stale-tracker warnings by design); `gen-{tsir-goldens,corpus-lean,lean-grids,lean-tokens,loop-examples} --check` all 0.
- Rebased onto main 6c6a849a (T-CLAIM-10 merged, T-BLT-33 claim). R4: the task lists no regenerated artifact; the full check's generator steps cover the rebased tree.
- Full `pnpm check` on the rebased tree (once, load ~27-37): exit 1; 90 steps, 89 ok, only vitest failed: 4 failed | 10469 passed. Failures: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests plus `packages/translate/test/oracle.test.ts` "no request that Node diverged on was answered by the oracle within the old 20 s window (T-TRK-03)", the diagnosed latent timing assumption (fixed by T-TRK-36), unrelated to this diff (front ownership only). baseline-only: yes (the known baseline plus the known T-TRK-03 oracle timing test).
- Open (not filed here): the zero-parameter `map` callback Lean elaboration gap (pre-existing on main) is for the orchestrator to file as a translate-lane task.
- Main moved during that run (T-BLT-26, T-CHK-29: `packages/front/src/types.ts`, `packages/tsir/src/schema.ts`, same package as this task), so `--ff-only` failed (lock released by the guard). Rebased onto main 6a266c88 and re-ran the full `pnpm check` once (§9): exit 1; 90 steps, only vitest failed: 7 failed | 10524 passed. These were the 3 KNOWN-FAILURE `evaluate-decision.differential` tests, the known T-TRK-03 `oracle.test.ts` timing test, and 3 load flakes in `packages/cli/test/drt.test.ts` ("the right version but `lake build tsl-oracle` fails": got "the Lean toolchain is not the pinned one") and `packages/cli/test/oracle-build.test.ts` (hung-lake timeout row; the async-adapter "noise before the version" row). Re-run alone per §11.10: `pnpm vitest run packages/cli/test/drt.test.ts packages/cli/test/oracle-build.test.ts` -> 2 files, 50 passed (loadavg 12.05 -> 14.62; during the full run 1-min load ~20-37). Fake-toolchain spawn tests, unrelated to this front-only diff. baseline-only: yes (baseline + T-TRK-03 + 3 timing flakes that pass alone).
- Main moved again (T-TRK-36: `packages/translate/test/oracle.test.ts` only, plus the T-OUT-09 claim); `--ff-only` failed (lock released by the guard). Rebased onto main 07a02350 and re-ran what those commits can affect (§9): `pnpm typecheck:packages` 0; `gen-{tsir-goldens,corpus-lean,lean-grids,lean-tokens,loop-examples} --check` all 0; `pnpm vitest run packages/translate/test/oracle.test.ts packages/front/test/ownership-exact.test.ts` -> 574 passed (the T-TRK-03 oracle row now passes); `check-plan` 0. No full re-run: the new commits touch neither `packages/front` nor any input of this diff.
- Main moved a third time (T-RUN-14: `packages/cli/src/lean/toolchain.ts`, `packages/cli/src/pipeline/drt-corpus.ts`, `packages/cli/test/oracle-build.test.ts`, `docs/cli.md`); rebased onto main a5444504 and re-ran what it can affect: `pnpm typecheck:packages` 0; the five generators `--check` 0; `pnpm vitest run packages/cli/test/oracle-build.test.ts packages/cli/test/drt.test.ts` -> 52 passed (load 14.4). No full re-run: no overlap with `packages/front`.
