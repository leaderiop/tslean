---
id: T-CHK-21
title: "Array-typed rest parameters (`...xs: number[]`): the extracted function, its call sites and the DRT call agree, or the declaration is refused"
phase: CHK
lane: front
status: done
owner: impl-T-CHK-21
claimed_at: 2026-10-05T13:40Z
size: S
priority: critical-path
depends_on: [T-CHK-06]
human_gate: null
touches:
  - "packages/front/test/rest-params.test.ts"
  - "packages/front/test/fixtures/rest-params/**"
  - "packages/drt/test/rest-params.test.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/block-lambda.test.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/fixtures/panic/input.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.20]
fulfils: []
relates: [T-CHK-06, T-CHK-08, T-CHK-18]
---

# T-CHK-21 — Array rest parameters agree with their call sites

> **Filed 2026-10-05 under PROTOCOL §6.5** (`[claude-filer21]`), from the T-CHK-06 round-1 implementer. Pre-existing on `main`.

## Goal
For `export function sum(...xs: number[]): number`, the extracted function, the TSIR call sites in the same program (`sum(1, 2, 3)`, `sum(...ys)`) and the DRT call of the same function all use one convention. Either they agree and the Node and Lean results match, or the declaration (or the call) is refused by a located diagnostic. No silent disagreement.

## Why
The T-CHK-06 implementer observed that a source function with an array-typed rest parameter is extracted as a function of ONE list parameter, and that DRT would call it with one array argument, while source semantics spread the arguments. Whether the generated sample inputs, the Lean call and the call sites line up was not verified. A mismatch is a spurious or missed DRT divergence or a silently wrong translation (critical-path).

## Findings addressed
- C09.20: closed (verified, then fixed or refused).

## Decision
- D-09 (lowering reads through the adapter; a shape the lowering cannot model is refused by kind). External rest parameters are the T-CHK-08/18/19 business and out of scope.

## Read first
- `packages/front/src/lower/` function-parameter lowering (rest flag handling), `packages/drt/src/run.ts` and `arbitrary.ts` (how a function's parameters become a call), `packages/translate` call emission for a same-program call with a spread or several arguments.

## Deliverables
- **Verify first** (record the observed behaviour in the handoff): extract `sum`, call it from a sibling with `sum(1,2,3)`, `sum()`, `sum(...ys)` and `sum(1, ...ys)`; run `ts-lean drt` and `verify` on it.
- **Fix or refuse:** (a) if call sites lower to a list argument and DRT calls `sum([a,b])` through the real-TS runner as `sum(...args)` consistently, pin it with tests and document it; (b) if they disagree, make them agree (the call-site lowering packs the arguments into the list; the DRT runner spreads the sample's list on the real TS side), or (c) refuse the rest-parameter declaration by a located code (reuse an existing code; a new code means a spec 008 row and a CCR reserved at claim).
- **Tests:** `packages/front/test/rest-params.test.ts` (+ fixture) pins the lowering of the parameter and of the four call shapes; `packages/drt/test/rest-params.test.ts` pins that the real-TS call and the Lean oracle call agree on a sample (use the existing support harness; add to SPAWNING_TESTS if it spawns).
- Files outside `touches` that the chosen fix needs are a §6.3 scope amendment with V8 ordering edges added in the same commit.

## Tests replaced (deleted / moved)
- **New at the interface:** the two test files above.
- **Deleted:** none. **Kept:** goldens, corpus, census.

## Acceptance criteria
- [ ] Observed behaviour recorded; the four call shapes agree between real TS and the Lean oracle, or the declaration is refused with the code asserted.
- [ ] Mutation: change the call-site packing (or the DRT spread) and the new tests fail by name.
- [ ] If the corpus or goldens change: the generators in D-11 order and a justified digest delta (R3).
- [ ] `node scripts/check-plan.mjs` exits 0.

## Out of scope
- External (library or package) rest parameters: T-CHK-08, T-CHK-18, T-CHK-19.
- Tuple-typed rest parameters of source functions beyond what T-CHK-06 admits.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T14:10Z · impl-T-CHK-21 · claimed → review
- Observed (before the fix, fixture `packages/front/test/fixtures/rest-params/input.ts`): `sum(...xs: number[])` was extracted with ONE `array` parameter; `sum(1,2,3)` and `sum()` lowered to `call` nodes with 3 and 0 positional arguments against it; `sum(...ys)` and `sum(1, ...ys)` were already refused (`TSL-E214`, spread argument); the DRT runner calls the real export as `target(...call.args)` (packages/drt/src/tsrunner.ts), one argument per parameter, so a sampled list reaches a rest parameter as ONE element (`sum([1,2,3])` returns `"01,2,3"`). Extracted function, call sites and DRT call disagreed (silent).
- Did: option (c), refuse, because TSIR carries no rest flag (a flag is a schema change, out of this task). `lower/module.ts`: a declaration with an array-typed rest parameter is refused (`TSL-E230`, new helper `refuseArrayRestParameter` in `lower/context.ts`; the tuple case keeps its T-P0-67 message). `lower/expr.ts` `lowerCall`: a call whose resolved signature has a rest parameter (a function-typed value `f: (...xs: number[]) => number`, a rest lambda, `xs.push.bind(xs)`) is refused (`TSL-E230`, `refuseArrayRestCall`), read through `certain`. A rest lambda handed to a library call keeps its opaque external (T-CHK-04, `everyWithRest`, new `everyRest` pin). Tests: `packages/front/test/rest-params.test.ts` (+ fixture), `packages/drt/test/rest-params.test.ts` (runner convention; the Lean oracle has no rest function to compare because none is extracted). Existing tests adapted (touches amended, plan commits 8c5b2725 and the follow-up): `block-lambda.test.ts` `mapRest` (named rest function used as a callback is now refused, `TSL-E217` on the user, `TSL-E230` on the declaration) and `receiver-mutation.test.ts` `indirectBind` (now `TSL-E230` before the `TSL-E313` scan).
- Acceptance:
  - `npx vitest run packages/front/test/rest-params.test.ts packages/drt/test/rest-params.test.ts` then exit 0, 11 passed
  - `npx vitest run --project unit` then exit 1 with exactly the 3 KNOWN-FAILURE lines (evaluate-decision differential), 6832 passed
  - `pnpm run typecheck:packages` then exit 0; `node scripts/check-front-hygiene.mjs` then exit 0; `node scripts/check-plan.mjs` then exit 0
  - `gen-corpus-lean`, `gen-tsir-goldens`, `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` each `--check` then exit 0 (corpus, goldens unchanged)
- Tree: code commit e56233c2 tree ca115ed6cef71a21773d9ca0d1a3c2974ba44ace; base main 8c5b2725 (claim e002e02d)
- Baseline-only: no
- Probes: 3 mutants, all killed: (1) drop the declaration refusal (killed by "the rest declaration is refused..."); (2) disable the call-site guard (4 tests killed); (3) DRT `target(...call.args)` to `target(call.args)` (killed by "the same list through a non-rest parameter agrees..."). Survivors: none.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: commit e56233c2
- Deviations: (1) the task offered (a)/(b)/(c); (c) chosen, code reused `TSL-E230` (no spec 008 row, no CCR). (2) `touches` amended twice (PROTOCOL 6.3): lower/{context,module,expr}.ts with V8 edges T-FLOW-17, T-BLT-07, T-BLT-08, T-CHK-13, T-OUT-05 depend on T-CHK-21; then block-lambda.test.ts and receiver-mutation.test.ts (no overlap). (3) No Lean oracle comparison of the four shapes: no rest function is extracted any more; the DRT test pins the runner convention instead. (4) The drt test is not in SPAWNING_TESTS: it uses a worker thread, not a child-process API (tests/vitest-projects.test.ts rule (d) passes); vitest.config.ts untouched. (5) Census cmp not run (task: census "kept", no lowering change reaches the corpus: corpus and goldens byte-identical).
- Open: narrowing: a named rest function used as a library callback (`xs.map(restArgs)`) was an opaque external before and is refused now; supporting rest functions needs a TSIR rest flag (packing at call sites, spreading in DRT), a schema change not filed here. A task for that may be filed by the filer if wanted.
- Next: T-FLOW-17, T-BLT-07/08, T-CHK-13, T-OUT-05 now wait for this merge (lower/expr.ts, context.ts).

### 2026-10-05T16:05Z · reviewer-T-CHK-21 · review → in-progress (changes requested)
- Verdict: CHANGES REQUESTED. Option (c) is permitted by the task text; the declaration and identifier-call guards work for every declaration shape I probed. One soundness hole remains.
- Probed on e102fb8e (throwaway fixture, removed): refused with TSL-E230: `...xs: number[]`, `readonly number[]`, `Array<string>`, leading+rest, optional+rest, arrow const, function expression, overloads with a rest implementation/overload; generic rest refused TSL-E122 (generic, pre-existing); class constructor/method/static/arrow property, interface method/field callers, object-literal method are all refused by other codes (E121/E213/E205/E214), none extracted; `.bind` TSL-E230, `.call`/`.apply` TSL-E313, named rest fn as callback TSL-E217 (acceptable narrowing: the old opaque-external of a refused named function was unsound for the same reason, and the rest fn itself is now refused). Type-only `(...a: number[]) => R` params/fields extract (no call of a rest signature; the only call path is refused). tests: rest-params front+drt 11 passed, exit 0.
- DEFECT 1 (blocking): a rest LAMBDA still lowers with ONE list parameter (lowerLambda, packages/front/src/lower/expr.ts ~1518 refuses only the tuple rest). Probe: `export function apply2(f: (a: number, b: number) => number): number { return f(1, 2) }` with `export function passLambda(): number { return apply2((...xs: number[]) => xs.length) }` and `lamAsVar` (`const f = (...xs: number[]) => xs.length; return apply2(f)`) both EXTRACT: the lambda is a one-list-parameter closure and `f(1, 2)` (fn-typed parameter, non-rest signature) passes two positional arguments: the same C09.20 disagreement through a closure, silently. `ret()` returning a rest lambda and `mapLam` also extract. Fix: refuse an array rest parameter in lowerLambda with `refuseArrayRestParameter` (mirror module.ts). This changes the `everyWithRest` / `mapRest` (panic fixture) / `everyRest` pins from opaque-external extracted to refused TSL-E230; update those pins and the lower-panic/sweep expectations, state that narrowing in the handoff (rest callbacks inline to library calls: refused, since the lambda is a lowered one-list closure the real library calls with several arguments).
- Findings checklist:
  - [x] lowerLambda: refuse array-typed rest parameter (TSL-E230); add passLambda/lamAsVar/ret/mapLam-shaped cases to the rest-params fixture and test.
  - [x] Adapt `everyWithRest` (expr fixture), panic `mapRest`, rest-params `everyRest` pins; re-run lower-expr, lower-panic, block-lambda tests; extend touches only if a new test file is edited (lower-expr.test.ts, panic test) with V8 check.
  - [x] Mutation: drop the new lambda refusal, new tests fail by name.
  - [x] The DRT test is not tautological (verified: `target(call.args)` mutant by implementer killed), no change requested there.
- Not yet run by reviewer (deferred until the fix): generators --check, census cmp, verify --gate, plan-commit V8 edge audit.
- Gaps to file (do not file here): (G1) real rest-parameter support: TSIR rest flag + packing at call sites + DRT spreading; (G2) mono/generic rest `...xs: T[]` currently TSL-E122 only because generics, should be re-checked once G1 lands.

### 2026-10-05T16:20Z · impl-T-CHK-21 · in-progress → review (review round 1 fixed)
- Did: DEFECT 1 fixed. `lower/expr.ts` `lowerLambda`: any rest parameter of a lambda is refused (`TSL-E230`; the tuple case keeps its T-P0-67 message, every other type goes to `refuseArrayRestParameter`), mirroring `module.ts`. Probed every function-valued position with a rest lambda reaching a fixed-arity call (fixture `rest-params/input.ts`, all refused, none extracted): argument (`passLambda`), const then argument (`lamAsVar`), returned (`ret`), `xs.map` (`mapLam`), `xs.every` (`everyRest`), function expression (`fnExprRest`), conditional (`condRest`), `??` (`coalesceRest`), array element (`arrayElemRest`), generic `T` callback (`genericRest`; the generic callee itself extracts as a monomorphic instance, only the call site is refused), `satisfies` (`satisfiesRest`), `as` (`asRest`), record field (`recordRest`), argument default (`defaultRest`, TSL-E230). Impossible/refused by other codes: object-literal method shorthand (`objMethodRest`, TSL-E214), IIFE (`iifeRest`, TSL-E213). Tests: `rest-params.test.ts` now 26 cases (per-shape table with the located line check for passLambda/lamAsVar/ret; `lambdaRest` now refused at the lambda, `fnParam` still at the call); `lower-expr.test.ts` pin `everyWithRest` flipped from `extCall` to `TSL-E230`; panic fixture `mapRest` comment updated (outcome now refused TSL-E230; no lower-panic assertion on it, the sweep only needs it unreachable-safe); `block-lambda.test.ts` comment updated; `everyRest` moved from "extracted" to the refused table.
- NARROWING (stated per review): a rest callback lambda handed to a library call (`xs.every((...seen) => ...)`, `xs.map((...a) => ...)`), which was an opaque external extraction, is now refused (TSL-E230). Reason: the lambda lowers to a ONE-list closure while the library calls it with several arguments. Real support is gap G1 (TSIR rest flag + packing + DRT spread), filer's.
- Acceptance (all in worktree ../tsl-T-CHK-21; TMPDIR=$PWD/.tmp):
  - `pnpm run typecheck:packages` then exit 0
  - `node scripts/check-front-hygiene.mjs` then exit 0; `node scripts/check-plan.mjs` then exit 0 (two pre-existing active-overlap warnings T-FLOW-06/T-P2-57, T-CHK-11/T-P2-57)
  - `node scripts/check-plan.mjs --check-trackers` on the branch then exit 1 (branch trackers are stale by design, never edited on a branch; exit 0 on main after the plan commit 30ba68bf)
  - `npx vitest run packages/front packages/drt` then exit 0, 71 files, 4425 passed (includes lower-panic, lower-expr, block-lambda, receiver-mutation, rest-params front+drt)
  - `node scripts/gen-corpus-lean.mjs --check`, `gen-tsir-goldens`, `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` (each `--check`) then exit 0
  - `node scripts/tsl-census.mjs` on this branch and on a fresh clean main worktree (30ba68bf), `cmp` of the two `qadi.json` then exit 0 (also equal to the committed file; tracked file unchanged)
  - `pnpm ts-lean verify --gate --report <scratch> --digest <scratch>` then exit 0 (verdict pass, 248 extracted, 586 PROVEN); `cmp` of the digest against `packages/cli/test/golden/corpus.report.digest.json` then exit 0 (claims part unchanged)
  - Full `pnpm check` not run: diff touches no scripts/**, vitest.config.*, package.json, lockfile, lakefile, lean-toolchain, schema.ts; disk ~4 GiB.
- Tree: see the commit (git rev-parse HEAD^{tree}); base main 30ba68bf
- Baseline-only: no
- Probes: 3 mutants this round, all killed. (1) lambda rest refusal dropped (rest guard left tuple-only): 16 tests fail by name (every "a rest lambda ..." case, "the lambda refusal is located...", "a rest lambda that is called in place...", and lower-expr `everyWithRest`); (2) module.ts array-declaration refusal dropped: "the rest declaration is refused by TSL-E230..." fails; (3) call-site guard `rest === true` forced false: `sum(1, 2, 3)`, `sum()`, "a call of a rest-typed function parameter..." fail. Survivors: none. (A first, cruder mutant, casting the type through, crashed the file at collection; replaced by (1).)
- Regenerated artifacts: unchanged (corpus, goldens, loop examples, grids, tokens, census, digest all byte-identical)
- Flakes: none
- Evidence: commit of this entry
- Deviations: (1) `touches` amended again (PROTOCOL 6.3, plan commit 30ba68bf on main, mirrored here): `packages/front/test/lower-expr.test.ts`, `packages/front/test/fixtures/panic/input.ts`; V8: no open task other than T-CHK-13 (already depends on T-CHK-21) lists them; `lower-panic.test.ts` NOT edited (T-FLOW-11 overlap), so no assertion pins `mapRest` there, only the fixture comment changed. (2) Census cmp ran this round; it wrote only the known cache files under `../qadi/node_modules/.cache/tsl-census/*.json` (T-TRK-16), twice (clean main run and branch run). (3) The `--check-trackers` exit 1 on the branch is expected (above).
- Open: G1 (real rest-parameter support) stays with the filer; G2 (generic `...xs: T[]` re-check once G1 lands). Risks: none new.
- Next: merge as usual; T-FLOW-17, T-BLT-07/08, T-CHK-13, T-OUT-05 wait for this merge.

### 2026-10-05T17:00Z · reviewer-2-T-CHK-21 · review → done (approved)
- Verdict: APPROVED. Round-1 DEFECT 1 is fixed: `lowerLambda` refuses every rest parameter (TSL-E230; tuple rest keeps its T-P0-67 message). The narrowing (rest callback lambdas to library calls were opaque externals, now TSL-E230) is stated in the round-1 fix entry and the pins were flipped legitimately (`everyWithRest`, `mapRest`, `everyRest`, `indirectBind`).
- Own probes (throwaway fixture, removed), ~60 shapes. Refused, none extracted: declarations `...xs: number[]`, `readonly number[]`, `Array<T>`, leading+rest, optional+rest, overloads (all three signatures), arrow const, function expression, class method (E230), static method, constructor (E121), object-literal method (E214), generic `...xs: T[]` (E122) and its call (E230); rest lambdas as argument, via const, returned, to `map`/`filter`/`reduce`/`every`, conditional, `??`, array element, record field, generic T callback, `satisfies`/`as`, argument default, closures stored in Map/Set, reassigned `let`, object-literal field, `composeAB(restLambda, g)` (E230), IIFE (E213), `.call`/`.apply`/`.bind`/`Function.prototype.call.call` (E230); call sites: type alias `RT` (E230), optional-chained `g?.()` (E230), interface/field/record callers (E213), `new C(1,2)` (E205), union of function types (E103), local `const f = o.f; f(1)` (E230). Unchanged: non-rest array param, `Math.max(1,2,3)` extract; `Math.max(...xs)` and spread into a fixed-arity call keep E214.
- Certain-wrapping: call-site read is `certain(() => ctx.adapter.resolvedSignature/signatureShape(...))`; declaration/lambda reads use the already-mapped parameter type and syntax token; lower-panic and sweep pass (packages/front 4425 passed).
- Commands (worktree, all unpiped to files, exit codes): typecheck:packages 0; check-front-hygiene 0; check-plan 0; gen-corpus-lean/gen-tsir-goldens/gen-loop-examples/gen-lean-grids/gen-lean-tokens `--check` 0 each; `npx vitest run packages/front packages/drt` 0 (71 files, 4425 passed; the RangeError text is the asyncStack fixture's expected output); census on clean main worktree (30ba68bf) vs branch, `cmp` qadi.json 0 (wrote only `../qadi/node_modules/.cache/tsl-census/*.json`, twice); `ts-lean verify --gate` 0 (pass, 248 extracted, 586 PROVEN); digest `cmp` against committed golden 0 (claims part identical).
- Mutations (own): (1) lambda refusal narrowed to tuple only: killed; (2) call-site guard only when zero arguments: killed; (3) declaration refusal bypassed for the first parameter: killed by "the rest declaration is refused..." . Survivors: none.
- Plan edges verified: T-FLOW-17, T-BLT-07/08, T-CHK-13, T-OUT-05 depend on T-CHK-21; T-SRC-04/T-BLT-11 (receiver-mutation.test.ts) are ordered after T-BLT-08 transitively.
- Gaps to file (not filed): G1 real rest-parameter support (TSIR rest flag, packing at call sites, DRT spread; already known); G2 generic `...xs: T[]` re-check after G1; G3 a function TYPE with a rest parameter used as a parameter/field type (`f: (...xs: number[]) => number`) still extracts when never called (`takeRestTyped((a) => a)` extracts; `xs.map(f)` with such an `f` extracts): the rest signature maps to a one-list function type, so the caller-supplied fixed-arity function and the type disagree in the IR; no rest function can be supplied (all are refused), so no silent wrong value was found, but the type-level mismatch should be refused or modelled with G1.
- Full `pnpm check` not run (cheap gate; diff touches no scripts/vitest config/lock/schema; disk 4 GiB).
