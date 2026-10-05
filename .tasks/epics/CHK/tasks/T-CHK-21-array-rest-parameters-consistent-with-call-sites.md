---
id: T-CHK-21
title: "Array-typed rest parameters (`...xs: number[]`): the extracted function, its call sites and the DRT call agree, or the declaration is refused"
phase: CHK
lane: front
status: claimed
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
