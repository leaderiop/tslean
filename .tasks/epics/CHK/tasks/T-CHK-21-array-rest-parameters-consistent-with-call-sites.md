---
id: T-CHK-21
title: "Array-typed rest parameters (`...xs: number[]`): the extracted function, its call sites and the DRT call agree, or the declaration is refused"
phase: CHK
lane: front
status: in-progress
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
  - [ ] lowerLambda: refuse array-typed rest parameter (TSL-E230); add passLambda/lamAsVar/ret/mapLam-shaped cases to the rest-params fixture and test.
  - [ ] Adapt `everyWithRest` (expr fixture), panic `mapRest`, rest-params `everyRest` pins; re-run lower-expr, lower-panic, block-lambda tests; extend touches only if a new test file is edited (lower-expr.test.ts, panic test) with V8 check.
  - [ ] Mutation: drop the new lambda refusal, new tests fail by name.
  - [ ] The DRT test is not tautological (verified: `target(call.args)` mutant by implementer killed), no change requested there.
- Not yet run by reviewer (deferred until the fix): generators --check, census cmp, verify --gate, plan-commit V8 edge audit.
- Gaps to file (do not file here): (G1) real rest-parameter support: TSIR rest flag + packing at call sites + DRT spreading; (G2) mono/generic rest `...xs: T[]` currently TSL-E122 only because generics, should be re-checked once G1 lands.
