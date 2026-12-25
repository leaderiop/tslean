---
id: T-P6-216
title: "Reads of a tuple that are refused: `t?.[1]`, `t?.length`, and `t.length` where a member is `unknown`"
phase: P6
lane: translate
status: review
owner: wf177-impl-T-P6-216
claimed_at: 2026-12-25T16:59:36Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/translate/src/expr.ts"
  - "packages/front/test/reads-of-an-absent-tuple.test.ts"
  - "packages/front/test/fixtures/reads-of-an-absent-tuple/**"
  - "packages/translate/test/reads-of-an-absent-tuple.test.ts"
  - "packages/translate/test/fixtures/reads-of-an-absent-tuple/**"
  - "packages/translate/src/types.ts"
  - "packages/translate/test/tuples.test.ts"
  - "packages/translate/test/fixtures/tuples/refused.ts"
  - "packages/translate/test/optional-element-both-nils.test.ts"
  - "packages/translate/test/fixtures/optional-element-both-nils/refused.ts"
  - "packages/front/test/optional-list-of-unknown.test.ts"
  - "packages/front/test/fixtures/optional-list-of-unknown/refused.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/mutation-expr-s03.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-216 — reads of an absent tuple

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf176-impl-T-P6-210: found by the probe of that task, with no `?.` in play unless said. Loud: a located refusal.

## Goal
A member and the length of a tuple are read through `?.` at each nil, and the length of a tuple does not depend on the types of its members.

## Why
```ts
export function member(t: readonly [string, number] | undefined): number | undefined { return t?.[1] }
export function arity(t: readonly [string, unknown]): number { return t.length }
```
is refused: `member` TSL-E500 "a read `t?.[k]` of an optional tuple has no emission (a tuple is a product, not a list)", `arity` TSL-E101. A member is a projection of the payload, as a field of a record is, and `(o?.f)` is emitted; the length is the arity.

## Read first
- `packages/translate/src/expr.ts`: `emitTupleRead`, `receiverTuple`, the `field` case (the tuple receiver, the chained field), `chainOption`
- `packages/front/src/lower/unknown-uses.ts`: the `field` case

## Instructions
1. Red first: a member and the length, at `undefined`, `null` and both, with a member that is `unknown`, one that may be `undefined`, and one that may be `null` (its two nils would be kept apart: refused, located, as for a field).
2. Emit the projection over `chainOption`; a member that is `unknown` is the carrier (`carrierAt`).

## Acceptance criteria
- [x] `npx vitest run packages/front/test/reads-of-an-absent-tuple.test.ts packages/translate/test/reads-of-an-absent-tuple.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form of instruction 1 that is admitted
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The reads of a list and of a record field through `?.` (T-P6-210).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T20:59Z · wf177-impl-T-P6-216 · in-progress → review
- Did:
  - `translate/src/expr.ts`: `t?.[k]` is the projection of the payload over `chainOption` (`Option.map`, `Option.bind` for a member that may be `undefined`), then taken to the type of the node by the steps an array element goes through (`emitAbsentableRead`, split out of `emitIndex`). `t?.length` is the arity over the same option. `storedType` finds the declared type of the member through the chain, so a claim about it is checked.
  - `translate/src/types.ts`: `readsCarrierElement` answers for a tuple member too, present or absent; the second rule, `readsCarrierMember`, is deleted.
  - `translate/src/model-run.ts`: the run of a constant finds that declared type too. Without it a false type predicate about `t?.[0]` passed the run and only Lean rejected the constant.
  - `translate/src/stmt.ts`: a use of one function of an optional tuple says nothing of the others, as for a plain tuple. Without it the emitted Lean did not elaborate.
  - `front/src/lower/unknown-uses.ts`: the length of a tuple is admitted whatever `unknown` values the members hold.
- Acceptance:
  - `npx vitest run packages/front/test/reads-of-an-absent-tuple.test.ts packages/translate/test/reads-of-an-absent-tuple.test.ts` → exit 0. Red before the fix: the fixture was extracted and translated on the old sources, and every `?.` read was refused TSL-E500, every length over an `unknown` member TSL-E101.
  - `gen-tsir-goldens.mjs --check` → exit 0, 53 identical; `gen-corpus-lean.mjs --check` → exit 0, 158 identical; `gen-loop-examples.mjs --check` → exit 0
  - `pnpm check`: deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-216`, `drt-mutation.mjs --check-fresh` → exit 0; `run-check.mjs --step` 71-census-freshness, 82, 83, 84, 85, 88-census-generality-fresh, 12, 13 → all passed; `packages/cli/test/verify.test.ts -t "exits 0, writes a schema-valid report"` → passed.
- Affected tests on the rebased tree: 43 files, 714 tests passed (task tests, `mutation-expr-s*`, `tuples`, `optional*`, `unknown*`, `present-index*`, `field-added*`, `index-var*`); 21 files, 852 passed (the guards, `model-run`, `mutation-model-run*`, `open*`, `function*`).
- Tree: a3a87bc347cc3bda48f15bdfe15cf310b70cef59 before this entry; base b8642438e
- Baseline-only: yes
- Probes: 20 hand-applied mutants, 20 killed. Rows = "every row and every constant agrees with Node", lies = "a false claim about a member", type = "by its type", refused = "a member that holds `null`…".
  - `expr.ts`: M1 the length ignores the chain → rows; M2 the length without `val?` → rows; M3 `storedType` not through the chain → rows, lies; M4 `unwrap` forced → type; M5 a `null` member admitted → type; M6 a nullable member admitted → refused; M7 only a member with both nils refused → refused; M8 `bind` → `map` → rows; M9 the read without `val?` → rows; M10 the member's alias not resolved → type; M11 the chain ignored by the member read → rows, refused, type
  - `types.ts`: M12 no tuple member is the carrier → rows, `unknown-tuple-member-narrowing`; M14 the member's alias not followed → type; M15 no rule for a tuple → rows
  - `unknown-uses.ts`: M16 the length of a tuple refused → "every read of the fixture is admitted"; M17 any property of a tuple → "only `length` is admitted"; M18 the shape not asked → the same
  - `model-run.ts`: M19, M20 the declared type of the member not found (optional tuple, any tuple) → lies
  - `stmt.ts`: M21 an optional tuple of two functions counted as one → rows
  - M13 (the carrier rule asked of an optional tuple only) was equivalent, which is why the two rules are now one.
- Regenerated artifacts: unchanged
- hub `packages/translate/src/expr.ts`: clean with T-P6-211 (shared 2/2)
- Flakes: none
- Tests moved: the six refusals of `t?.[0]`, `t?.length`, `r?.pair.length`, … in `tuples.test.ts`, the tuple row of `optional-element-both-nils.test.ts`, two of `optional-list-of-unknown.test.ts` (front) and two lines of `mutation-expr-s03.test.ts` pinned what this task admits; the same forms are Node-vs-Lean rows now.
- Deviations:
  1. `touches` grew by `types.ts`, `model-run.ts`, `stmt.ts` and the tests above, each amended on `main` before its edit. Estimate miss in the number of files.
  2. The work waited for T-P6-210 (before the claim), T-P6-222 (`model-run.ts`) and T-P6-223 (`stmt.ts`, `mutation-expr-s03.test.ts`).
  3. The wave prompt spoke of a reviewer's change request; there was none, this is the first implementation.
- Open: still refused, located: a member that holds `null` (as a field of a record is: its `null` and the `undefined` of the absent tuple would be one value), a computed index, a method. A member read by a string key (`t["1"]`, `t["length"]`, under `?.` or not) is refused TSL-E500 as a computed index: T-P6-235 covers it.
