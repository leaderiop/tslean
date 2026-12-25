---
id: T-P6-216
title: "Reads of a tuple that are refused: `t?.[1]`, `t?.length`, and `t.length` where a member is `unknown`"
phase: P6
lane: translate
status: done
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
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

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

### 2026-12-25T21:34Z · wf177-rev-T-P6-216 · review → in-progress (changes requested)
- Verdict: changes requested. One failing file in the pre-merge gate, caused by this task (it is no load flake and does not involve another task's change): `packages/translate/test/name-capture.test.ts > validator: invented names never meet source names (T-P2-40) > over every translator fixture`, 16 problems, all of `reads-of-an-absent-tuple/input.ts`. The implementer's affected-test list left this file out; it walks every translator fixture, so a new fixture always affects it.
- Findings:
  - [x] **F1, `packages/translate/src/expr.ts`, `emitChainedTupleRead`.** The projection is written `(fun t => t.1)`, and `t` is no closed binder of the emitter (`x`, `o`, `k`, `v`, `_`), nor an invented name. Write it with `o`, the binder of the projection of a field (`fun o => o.f`): ``(fun o => ${tupleProjection("o", k, …)})``. Do not add `t` to `CLOSED_BINDERS`: that widens the check, and T-P6-211 holds the file. The texts `fun t => t.…` pinned by "by its type: …" in `reads-of-an-absent-tuple.test.ts` change with it.
  - [x] **F2, `packages/translate/test/fixtures/reads-of-an-absent-tuple/input.ts`, `functions(some: boolean)`.** The validator reports ``local `some` is emitter vocabulary``. The emitted Lean is right (`«some#0»`): `withEmissionNames` renames the parameter and its uses and leaves the id in `ownership.borrowedLocals`, which the validator's scan of the JSON finds. Name the parameter otherwise (`there`).
  - [x] Then `npx vitest run packages/translate/test/name-capture.test.ts packages/translate/test/reads-of-an-absent-tuple.test.ts`. The reviewer tried F1 and F2 together: exit 0, 13 passed; the trial is not committed.
- Everything else is accepted: the diff is inside the deliverables, no tracker edit, touches-diff exit 0 (28 paths), the deviations are justified.
- Added by the reviewer (committed): the rows `second`, `TRUE_SECOND`, `LIE_SECOND` in `lies.ts` and their expectations. Before them the mutant "`model-run.ts#stored` takes member 0 of the tuple" survived the two task files; now it and the same mutant of `expr.ts#storedType` are killed by "a false claim about a member…".
- Mutations (independent, 15): 15 killed, one of them (R11, above) only after the added rows. The absent carrier `null` for `undef`; projection of member 0; bindings of the receiver dropped (member, length); the chained read taken as the plain one; the `null` member clause; the range check off by one; `unwrap` false; the carrier rule not through the option, or for any member; the declared type of member 0 (`model-run.ts`, `expr.ts`); `stmt.ts` not through the option; `unknown-uses.ts` not through the option, or without the shape.
- Probes: about 60 throwaway functions at each nil against Node in Lean (chains of two links, narrowing by `typeof`, a tag, `length` and truthiness, `for…of`, `some` / `every`, closures, functions in tuples, optional parameters, generics, mutation through a member): every emitted one that was run agrees with Node, the others are refused with a location; a false claim about a `null` tuple is TSL-E502 at the constant.
- Pre-merge gate on the rebased tree (base 55b09d472): `typecheck:packages`, `check-front-hygiene`, `check-plan`, goldens (53), corpus (158), loop examples, `drt-mutation --check-fresh` → exit 0; the static steps of §9.2 rule 3 and 53, 71 (two), 72, 73, 75, 88 → all passed; source guards 13 files, 259 passed; the wave's extra files 8 files, 312 passed; `verify.test.ts` digest → passed; `packages/front` → 238 files, 10357 passed (record d24063e7ef2a2d9c); `packages/translate` → **exit 1**, 298 of 299 files, 4213 of 4214 tests.
- Not merged.

### 2026-12-25T21:41Z · wf177-impl-T-P6-216 · in-progress → review
- Did (commit fe9db2d52):
  - F1: `emitChainedTupleRead` writes the projection as `(fun o => o.1)`, with the closed binder a field projection uses; `CLOSED_BINDERS` is unchanged. The texts pinned in `reads-of-an-absent-tuple.test.ts` follow.
  - F2: the parameter of `functions` in the fixture is `there`.
- Acceptance:
  - `npx vitest run packages/translate/test/name-capture.test.ts packages/translate/test/reads-of-an-absent-tuple.test.ts packages/front/test/reads-of-an-absent-tuple.test.ts` → exit 0, 21 passed (the Node-vs-Lean rows included)
  - `gen-tsir-goldens.mjs --check` (53), `gen-corpus-lean.mjs --check` (158), `gen-loop-examples.mjs --check` → exit 0
  - `pnpm check`: deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-216` (28 paths), `drt-mutation.mjs --check-fresh` → exit 0; `TSL_PARTIAL_OK=1 run-check.mjs --step` 12, 71-census-freshness, 74-corpus-lean, 77, 79, 82, 83, 84, 85, 86, 88-census-generality-fresh → exit 0, all passed.
- Affected tests: the translator tests that walk a tree of fixtures (`eq-audit`, `frac-search`, `lean-names`, `oracle`, `recursive`, `typed-walks`), `tuples`, `optional-element-both-nils`, `mutation-expr-s03`, `optional-list-of-unknown` (front) and the source guards → exit 0, 23 files, 560 passed.
- Mutation: the binder back to `t` → `name-capture.test.ts` and `reads-of-an-absent-tuple.test.ts` both fail (one test each).
- Tree: e7bb60c4bb6bbe5e6d7d5bae87e5e9392b5531a3 before this entry; not rebased (`main` has only plan commits since the base 55b09d472)
- Baseline-only: yes
- hub `packages/translate/src/expr.ts`: clean with T-P6-211
- Regenerated artifacts: unchanged. Flakes: none.
- Deviations: the whole suite of `packages/translate` was not run again; it is the reviewer's (§9.2 rule 3).
- Open: F2 is avoided in the fixture; its cause is filed as T-P6-246, a different one, in `scoped-names.ts` outside the touches. `withEmissionNames` leaves the three lists of `ownership` at the old id, and `backwardModeOf` reads two of them: with the parameter of the hand-built `bump` (`backward-module.ts`) named `some`, `bump` is refused TSL-E501 as not uniquely owned; named `there`, it is emitted. No emission of this task's fixture reads them.

### 2026-12-25T23:29Z · wf177-rev-T-P6-216 · review → done
- Verdict: approved, merged under §9.2. F1 and F2 are fixed as asked: the projection binds `o`, `CLOSED_BINDERS` is unchanged, the fixture's parameter is `there`.
- Scope: no tracker edit; `check-plan.mjs --touches-diff T-P6-216` → exit 0, 28 paths. The deviations are justified (suite and full check are not the implementer's under §9.2).
- The cause filed as T-P6-246 was reproduced: `l:c` → `l:some` in `backward-module.ts` refused `bump` TSL-E501, → `l:there` emitted it. That task has merged since.
- Fixed by the reviewer (test only): the hand-built function of "by its type: …" had no `ownership`, `typeParams` or `specs`, which TSIR requires. T-P6-246 reads `ownership`, so the test failed on the rebased tree (1 of 4238); with the fields it passes. No row was added or weakened.
- Mutations (independent, on the two task tests and `name-capture.test.ts`): 13 run, 13 killed. The binder `t`; a binder that is not the projected name; the arity of the projection fixed at 2; the `null` clause; `bind` and `map` swapped; `unwrap` false; the length without the chain; the arity + 1; the carrier rule for a present tuple only; `stmt.ts`, `model-run.ts` and `storedType` not through the option; `unknown-uses.ts` without tuples. The clean tree: 21 passed.
- Probes: 16 throwaway functions (a parameter named `o`, a closure over the tuple, labelled members, `length` compared with a member, narrowing by `length`, a loop, fields that hold an optional tuple), 74 guards, all equal to Node in Lean. Refused, located: `r?.p?.length` where the field holds `null` (TSL-E500), an optional or a rest member (TSL-E115).
- Pre-merge gate, final tree (base 01db4eaa8): `typecheck:packages`, `check-front-hygiene`, `check-plan`, goldens, corpus, loop examples, `drt-mutation --check-fresh` → exit 0; the static steps of §9.2 rule 3 → exit 3, their pass; steps 53, 71 (all), 72, 73, 75, 88 → exit 0; source guards 267 passed; the wave's extra files and the front tests of the task 318 passed; `packages/translate` → 303 files, 4241 passed (record e34b17967e931b4e).
- Run on an earlier base of this review and not again: `packages/front` → 238 files, 10357 passed (record b35f19699ecef02f), and the `verify.test.ts` digest → passed. `main` then gained T-P6-240, T-P6-244 and T-P6-246 (`packages/translate`, and `packages/tsir/src/flows.ts`), nothing in `packages/front`.
- Rebase: `fixtures/README.md` conflicted twice with a row appended beside this task's; both sides kept.
- `pnpm check`: deferred to the sentinel (§9.2)
- R4: goldens and corpus unchanged. Baseline-only: yes. Flakes: none.
