---
id: T-P6-297
title: "An own key that holds `undefined` or `null` is lost where a record flows into a union of records with no tag, so the `in` test gives another answer than Node"
phase: P6
lane: front
status: done
owner: wf197-impl-T-P6-297
claimed_at: 2026-12-26T10:55Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/fixtures/unsound-programs/expected-failures.json"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/nil-key-at-open-union.test.ts"
  - "packages/front/test/fixtures/nil-key-at-open-union/**"
  - "packages/translate/test/nil-key-at-open-union.test.ts"
  - "packages/translate/test/fixtures/nil-key-at-open-union/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
  - "fixtures/README.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-410
---

# T-P6-297 — own key holding undefined at an open union

> **Filed 2026-12-26 by the orchestrator**, from the coverage inventory the owner asked for (measured at 71744b2c2; the samples are in `~/.local/state/tslean-drafts/`).

## Goal
The presence of a key in a value of an open union is the presence it has in JavaScript.

## Why
```ts
type U = { readonly a: number } | { readonly b: string }
export function hasB(): boolean { const w = { a: 0, b: undefined }; const u: U = w; return "b" in u }   // Node: true, Lean: false
export function len(x: U): number { if ("b" in x) return x.b.length; return x.a }                      // len(w): Node throws TypeError, Lean returns 0
```

It type-checks under every strict flag and has no cast. The emitted term is `{ a := some x.a, b := none }` and the test is `!(u.b).isNone`. The declaration records `a:realm.6`, which EL-COMP-007 §6 (*The presence test*) justifies by "Verified code makes none: a flow into the union is refused unless exact". That is false here: the program builds the value itself. `ownership/exact.ts#nonRecordFlow` accepts a nil source at an optional slot without asking whether the target is an open record (inference of the inventory, check it). By reading, the same term is emitted for `b: null`, inside an array, for a `string | undefined` field that holds `undefined`, behind a cast, and with the two optional flags off. A field of another type (`b: 5`) is refused.

## Read first
- `packages/front/src/ownership/exact.ts#nonRecordFlow`, `packages/translate/src/convert.ts#rebuildRecord`, and the lowering of `in` in `packages/front/src/lower/expr.ts`
- T-P6-178, which added the presence test
- `/home/yopu/Project/Perso/tslean/research_notes/TypeScript full coverage for TSLean/issues/4-types.md` §1

## Instructions
1. Red first, against Node: the two functions above with `w` as a local and as a parameter, `b: null`, a `string | undefined` field, an array element, a cast, a field of a field, a function result, and the two optional flags off.
2. Either the flow is refused at its place, or the model keeps the key. Choose the one that states the truth with the least loss, and say why.
3. T-P6-277 (the DRT gate gives an explicit `undefined`) and T-P6-279 (a member no alias declares) touch the same union: read both first.
4. Correct the sentence of EL-COMP-007 §6 that calls this impossible.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/nil-key-at-open-union.test.ts packages/translate/test/nil-key-at-open-union.test.ts` → exit 0, red before the fix
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- Records with a tag.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T16:43Z · orchestrator · blocked → claimed
- `expected-failures.json` is a shared list now (PROTOCOL §8, append-only files): each fix removes its own key. `depends_on` −= T-P6-293, `touches` += the list. Next: delete the key `T-P6-297`, rebase, hand off for review.

### 2026-12-26T13:02Z · wf192-impl-T-P6-297 · in-progress → review
- Did: `packages/front/src/ownership/exact.ts`: `nonRecordFlow` refuses (`TSL-E305`) a record that may hold a key with `undefined` or `null` where it flows, at any depth, into the open record of records with no tag at a field that record holds as optional (`nilKey`, `mayHoldNil`). The analysis asks the same of an object literal, an update or a merge built at the open record itself, which no flow shows (`nilKeyBuilt`). A record built at the flow is read by what it writes (`mayHoldNilKey`, `valuedFields`), so `{ a, ...(b !== undefined ? { b } : {}) }` is admitted.
- Choice (instruction 2): refuse, not keep the key. The open record has one form for "absent" and "no value", and its test, narrowed read, codec and DRT encoding rely on that; keeping the key would be a new TSIR form. The front check alone is enough, so `convert.ts` is not touched.
- The inventory's inference was right, and three forms it does not name lost the key too: the literal written in place, a merge built at the union, and an optional source field (`b?: string`).
- T-P6-277 and T-P6-279 (instruction 3): neither covers this. The TSIR cannot tell `b?: string` under `exactOptionalPropertyTypes` from an optional field that may be `undefined`, so every optional source field is refused unless the build shows its value. T-P6-277 adds the marker for that.
- Acceptance:
  - `npx vitest run packages/front/test/nil-key-at-open-union.test.ts packages/translate/test/nil-key-at-open-union.test.ts` → exit 0 (in the run of 19 files below). Red with the source of `main`: 61 failed of the 87 tests there were then; rows were added since.
  - Mutants: 35 hand-applied on the front test, 34 killed (list below).
  - `pnpm check`: deferred to the sentinel (§9.2), box left unticked.
- Cheap gates, on the tree rebased onto 5254ba976, each exit 0: `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `--check` of gen-tsir-goldens (byte-identical), gen-corpus-lean (byte-identical) and gen-loop-examples; `node scripts/drt-mutation.mjs --check-fresh`; check-steps 10, 11, 12, 13, 65, 66, 67, 71-census-freshness, 71-tsir-determinism, 73, 79, 82, 83, 84, 85, 88 (the generality census is unchanged); `check-registries`, `check-links`, `check-ccr`; `npx vitest run` of 19 affected files (1349 passed) and of `packages/cli/test/{scale-bound,pipeline}.test.ts` (70 passed).
- Baseline-only: no full check run.
- Probes (mutation → killing row of the front test):
  - nilKey call removed → aliased, arm, assigned, besideText
  - nilKey: target.exact guard off → closed
  - nilKey: open source not excused → widerInList
  - nilKey: open source always excused → requiredElsewhere
  - nilKey: valued ignored → leftOut, leftOutBesideText, leftOutInArm, leftOutInArms
  - nilKey: mayHoldNil ignored → element, fieldOfField, functionResult, inList
  - nilKey: slot.optional ignored → common
  - mayHoldNil: option → aliased, copiedOrNone, copiedRequired, firstArm
  - mayHoldNil: nil kinds → arm, assigned, besideText, cast
  - cond: then only → lastArm
  - cond: else only → firstArm, taggedArm
  - cond: by type → leftOutInArms, leftOutOrNone, leftOutTagged
  - by type: presentPart → copiedOrNone
  - by type: one record → taggedArm
  - by type: never → aliased, arm, assigned, besideText
  - by type: open source not excused → copiedRequired, copiedUnion
  - by type: open source always excused → copiedRequired, requiredElsewhere
  - written ignored → firstArm, lastArm, literal, merged
  - written: any name → builtCommon, mergedAtUnion
  - written: any type → builtCommon, copiedAtUnion, copiedRequired, leftOut
  - copied ignored → copied, copiedAtUnion, copiedOrNone, copiedRequired
  - overriddenAfter ignored → overriddenInside
  - union drops valued → leftOutTagged
  - valuedFields: presentPart → leftOutInArms, leftOutOrNone, leftOutTagged
  - nilKeyBuilt removed → copiedAtUnion, copiedRequired, mergedAtUnion
  - nilKeyBuilt: closed too → closedMerge, copiedOrNone, firstArm, lastArm
  - nilKeyBuilt: required slot too → builtCommon
  - nilKeyBuilt: any expr → arm
  - writtenFields: then → firstArm, lastArm, merged, mergedAtUnion
  - writtenFields: else → mergedElse
  - option drops valued → leftOutInArms, leftOutOrNone, leftOutTagged
  - typeofUnion drops valued → leftOutBesideText
  - valued at depth → sameNameBelow
  - reason → aliased, arm, assigned, besideText
  - Survivor: `mayHoldNil` without `unaliased`. Equivalent today: no code of `packages/front/src/types` builds an `alias` declaration, so no field type refers to one. Kept because the walk around it resolves aliases in the same way.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Deviations: 1. EL-COMP-007 was held by T-P6-294, then by T-P6-300; it was added to the touches on `main` when free (5254ba976), before the edit. 2. `vitest.config.ts`: one `SPAWNING_TESTS` entry only.
- Open: T-P6-298 (filed, waits on T-P6-277). (a) A wrong value stays for an argument from outside verified code: `{ a: 0, c: undefined }` typed at a member with `c?: string | undefined` and tested at a union where another member requires `c`, since both unions are one record. (b) An exact optional field is refused where it could flow.

### 2026-12-26T13:25Z · wf192-rev-T-P6-297 · review → in-progress (changes requested)
- Reviewed d736d8744 (based on 5254ba976). One defect in the code. The rest holds: choice, scope, spec text, touches and deviations are accepted.
- Findings:
  - [ ] **F1. The walk forgets a key below the value when it met the same two types at the value.** `nonRecordPart` (`packages/front/src/ownership/exact.ts`) asks `pairs.firstVisit(src, dst)` without `valued`. The first visit of a pair excuses the fields the build shows (`valued`), the second one, below, excuses none, so it can find what the first did not. It is skipped, and `TSL-E305` is not reported. That breaks "at any depth" (EL-COMP-007 §6) and the statement of `RelatedPairs`, "the first visit relates everything below the pair, so a second one finds nothing more". Type-correct under every strict flag, no cast:
    ```ts
    interface HA { readonly v: { readonly a: number; readonly h: HA | undefined } | { readonly b: string; readonly h: HA | undefined } }
    type UA = { readonly a: number; readonly h: HA | undefined } | { readonly b: string; readonly h: HA | undefined }
    interface HW { readonly v: { a: number; b?: string | undefined; h: HW | undefined } }
    function build(b: string | undefined, h: HW | undefined): UA { return { a: 0, h, ...(b !== undefined ? { b } : {}) } }   // extracted; must be TSL-E305 at `h.v.b`
    function control(h: HW): UA { return { a: 0, h } }                                                                      // refused TSL-E305 at `h.v.b`, right
    // build("s", { v: { a: 0, b: undefined, h: undefined } }): `"b" in r.h.v` is true in Node
    ```
    No wrong Lean value was found: the translator refuses `build` with `TSL-E512` (a recursive conversion, or a union into a record, has none). That is a limit of the conversions, not this rule, so the front must refuse it itself.
    Fix: make what is excused part of the visit, as `position` does for the other walks (`firstVisit(src, dst, <valued, in a fixed order>)`). Tried by the reviewer: `build` is refused at `h.v.b`, and the 119 tests of the two files pass.
  - [ ] **F2.** A row for `build` in `LOST` (path `h.v.b`), with both optional flags, and one admitted recursive value beside it. The mutant that drops the new part of the visit must be killed. Correct the comment of `RelatedPairs` or of `nonRecordPart` so that it says why the pair alone is not enough.
- Acceptance: `npx vitest run packages/front/test/nil-key-at-open-union.test.ts packages/translate/test/nil-key-at-open-union.test.ts` → exit 0, 119 passed.
- Cheap gates, each exit 0: `pnpm typecheck:packages`; `check-front-hygiene`; `check-plan`; `check-plan --touches-diff T-P6-297` (14 paths, all inside); `check-registries`; `check-links`; `check-ccr`; no tracker in the diff.
- Mutants of the reviewer on the front test, 9 of 9 killed: exact target not excused → closed; required slot asked too → common; `typeofUnion` drops `valued` → leftOutBesideText; `overriddenAfter` ignored → overriddenInside; `||` of the arms as `&&` → taggedArm; `nilKeyBuilt` not reported → mergedAtUnion; `valued` passed below → sameNameBelow; nil kinds only by option → 44 rows; `when` of a merge ignored → merged.
- Probes: about 100 functions at the neighbouring forms (generic instances, promises, sets, maps, callbacks, rest and default parameters, class fields, constants, tuples, spreads in spreads, casts, `satisfies`, interior writes). Only F1 let a key through.
- Note, no change asked: a build returned by a callback with no result type (`xs.map((b) => ({ a: 0, ...(b !== undefined ? { b } : {}) }))` into `U[]`) is refused, since its type decides there. `(b): U => …` is admitted.
- Not run: the pre-merge gate (only for an approval, §9.2). Baseline-only: no full check run.

### 2026-12-26T13:50Z · wf192-impl-T-P6-297 · in-progress → review (F1 and F2 fixed)
- Did:
  - F1, `packages/front/src/ownership/exact.ts`: what is excused at a pair (`valued`) is part of the visit of `nonRecordPart`, so the pair met again below the value is walked again with nothing excused.
  - F1, second part, not in the finding: `valuedFields` named every field that holds a value, also for a value that is not built at the flow (a parameter). With the new visit alone, the walk then met every recursive pair twice and named a deeper place than the first one: `deep-flow-relations.test.ts` was red (`next.l` for `l`). It now names only the fields whose type allows a key without a value and whose build excludes it: none for a value that is not a build. The condition "the type allows it" was written twice and is now `nilKeyByType`.
  - F2: refused rows `sameBelow` (the reviewer's `build`), `sameBelowOrNone`, `sameBelowBesideText` (path `h.v.b`) and `sameBelowInList` (`h.vs.[].b`); admitted rows `fullBelow` and `ownBelow`; all with both flag configurations. In Node `in` answers `true` at the refused place of `sameBelow` and `sameBelowInList`. The comments of `RelatedPairs`, `nonRecordFlow` and `nonRecordPart` say why the pair alone is not enough.
  - The other walks over `RelatedPairs` were read for the same cause: `missingField` has its position in the visit; the answer of `narrowedPart` depends on the two types only; `widerRecordFlow` starts a new walk below a key it excuses. No change there.
- Acceptance: `npx vitest run packages/front/test/nil-key-at-open-union.test.ts packages/translate/test/nil-key-at-open-union.test.ts`, inside the run of 56 files below → exit 0. The rows of `sameBelow`, `sameBelowOrNone` and `sameBelowBesideText` were red before the fix; `sameBelowInList` in its final form is red under the mutant that restores the old visit. `pnpm check`: deferred to the sentinel (§9.2), box left unticked.
- Cheap gates on the final code, each exit 0: `pnpm typecheck:packages`; `check-front-hygiene`; `check-plan`; `check-plan --touches-diff T-P6-297`; `check-registries`; `check-links`; `check-ccr`; `--check` of gen-tsir-goldens, gen-corpus-lean and gen-loop-examples; `drt-mutation --check-fresh`; check-steps 10, 11, 12, 13, 65, 66, 67, 70, 71-census-freshness, 71-tsir-determinism, 72, 73, 79, 82, 83, 84, 85, 88. `npx vitest run` of 56 files (the task's two, the flow and exactness tests, and every front or translate test that names `TSL-E305` or records with no tag) → exit 0, 3038 passed.
- Tree: base 5254ba976, not rebased in this round (`main` has moved).
- Baseline-only: no full check run.
- Probes (on `nil-key-at-open-union`, `deep-flow-relations` and `flow-relations-below` of front; mutation → killing row), 10 of 10 killed:
  - visit without `valued` → sameBelow, sameBelowOrNone, sameBelowBesideText, sameBelowInList
  - `valued` passed below → sameNameBelow and the four above
  - valuedFields: not narrowed by type → "an unsafe pair of recursive records is refused at its first occurrence"
  - valuedFields: build ignored → aliased, arm, literal
  - valuedFields: always none → leftOut, fullBelow
  - nilKeyByType: open source not excused → wider, widerInList, copiedUnion
  - nilKeyByType: open source always excused → requiredElsewhere, copiedRequired
  - nilKeyByType: `mayHoldNil` ignored → common, every
  - nilKey: `valued` ignored → leftOut, fullBelow
  - by type: any name → copiedAtUnion, copiedRequired
- Regenerated artifacts: unchanged.
- Flakes: check-step 71-census-freshness replayed once by itself (`Explanation.ts` extraction-failed in its first replay, load about 70) and exited 0.
- Deviations: none.
- Open: a build whose recursive type has another refused place can name it one level deeper than its first occurrence, since the pair is walked twice there. The flow is refused in both cases.
- Next: nothing beyond the review.

### 2026-12-26T13:55Z · wf192-rev-T-P6-297 · review → in-progress (changes requested)
- Reviewed b9bd87c90, then rebased onto e95443aad: `spec/README.md` conflicted (append-only), this task's row is now revision 1.416 above 1.415 and 1.414; no other conflict, `exact.ts` unchanged by the rebase. F1 and F2 are closed. One new finding, of the opposite kind: a form that was right on `main` is refused.
- Findings:
  - [ ] **F3. A build below the value is judged by its type, so the form the message recommends is refused there.** `valuedFields` is asked of the flow's value only, and `inner` of `nonRecordPart` relates what is below by types. All of these are type-correct, are extracted with the `exact.ts` of `main`, and are now `TSL-E305` at `u.b` or `[].b`, with a message that says to write what is already written:
    ```ts
    type U = { readonly a: number } | { readonly b: string }
    export function field(b: string | undefined): { readonly u: U } { return { u: { a: 0, ...(b !== undefined ? { b } : {}) } } }
    export function arg(b: string | undefined): boolean { return take({ u: { a: 0, ...(b !== undefined ? { b } : {}) } }) }      // take(h: { readonly u: U })
    export function tagged(b: string | undefined): Tagged { return { k: "x", u: { a: 0, ...(b !== undefined ? { b } : {}) } } }
    export function element(b: string | undefined): readonly U[] { return [{ a: 0, ...(b !== undefined ? { b } : {}) }] }
    export function update(b: string | undefined, o: IU): IU { return { ...o, u: { a: 0, ...(b !== undefined ? { b } : {}) } } }  // interface IU { readonly u: U; ... }
    export function merge(b: string | undefined, c: boolean): { readonly u: U; readonly z?: number } { return { u: { a: 0, ...(b !== undefined ? { b } : {}) }, ...(c ? { z: 1 } : {}) } }
    ```
    With the `exact.ts` of `main`, the field and the element form agree with Node in the real Lean compiler, for `"x"` and for `undefined` (two rows added to the translate test for the probe, `"b" in` read after the flow). So this is a loss without a gain in soundness, against instruction 2 ("the least loss"), and the general rule is the one the task already states: a record built at the flow is known by what it writes. It holds at each place the build shows, not only at its top. T-P6-298 does not list it, and its marker cannot cover it with the optional flags off.
    Fix: let the walk go down the build with the type. Where the value is a build, the field a target slot takes is related from the expressions written for it, each with its own `valued` (an element of an array literal in the same way, an arm of a conditional as now), and by type where a spread, a call or a name gives it. What the walk knows of the value stays part of the visit (F1).
  - [ ] **F4.** Rows for F3 with both optional flags, admitted: the six above, a build in a build (`{ v: { u: … } }`), and the recursive one (`l: { v: { a: 1, l: w, r: undefined, ...(b !== undefined ? { b } : {}) } }` with a full `w`). Refused beside them: `{ u: { a: 0, b } }`; `{ u: { a: 0, ...(b !== undefined ? { b } : {}) }, ...(c ? { u: w } : {}) }` with `w: Nil` (one of two writers shows it, the other does not); `[{ a: 0, ...(b !== undefined ? { b } : {}) }, w]`; the recursive one with a `w` that may hold a nil. A field and an element row in the translate test. The mutant that relates below by type only must be killed, and the one that takes the first writer only. §6 of EL-COMP-007 says "a record built at the flow itself": say that it holds below too.
- Acceptance, on the rebased tree: `npx vitest run packages/front/test/nil-key-at-open-union.test.ts packages/translate/test/nil-key-at-open-union.test.ts` → exit 0, 131 passed.
- Cheap gates on the rebased tree, each exit 0: `pnpm typecheck:packages`; `check-front-hygiene`; `check-plan`; `check-plan --touches-diff T-P6-297` (14 paths, all inside); `check-registries`; `check-links`; `check-ccr`; no tracker in the diff.
- Mutants of the reviewer, on `nil-key-at-open-union`, `deep-flow-relations` and `flow-relations-below` of front, 15 of 15 killed: visit without `valued`, or with its size only → the four `sameBelow*` rows; `valued` dropped at an option → leftOutOrNone, at a union of primitives → leftOutBesideText, at a source union → leftOutTagged; `valued` passed below → `sameBelow*`; `valuedFields` without the type filter → "refused at its first occurrence", without `presentPart` → leftOutInArms, all excused → 53 tests, none excused → 26; `nilKeyByType` closed only → requiredElsewhere, optional never → 24; `valued` not passed by the analysis → 26; `nilKeyBuilt` silent → mergedAtUnion; `overriddenAfter` ignored → overriddenInside.
- Probes: 50 functions (recursion through the excused field itself, mutual recursion, two recursive fields, tagged unions, lists, maps, array methods, `??`, `||`, defaults, promises, tuples, dictionaries). No key was let through. Every wrong refusal is F3.
- Accepted: the open point of the implementer (a deeper place named for some recursive builds).
- Not run: the pre-merge gate (only for an approval, §9.2). Baseline-only: no full check run.

### 2026-12-26T14:48Z · wf192-impl-T-P6-297 · in-progress → review (F3 and F4 fixed)
- Did:
  - F3, `packages/front/src/ownership/exact.ts`: the walk of `nonRecordFlow` goes down what is known of the value (`Origin`: an expression that builds it, or a type) together with its type. A field is related from every expression that may write it (`writtenBy`: from the last writer to the first certain one), an element from every item, a function's result from every return, a choice (`?:`, `??`, `||`, `&&`) from each operand. A name and a call are known by their type, and so is what a spread copies or a cast changes, unless it is built there. The origins are part of the visit (F1). They replace `valued`, `valuedFields` and `writtenFields`.
  - Same cause, found by probes, fixed here: (a) the argument of a library call (`xs.push({ a: 0, ...guard })`, `Map#set`, `concat`, `Array.of`, `Object.values`) was refused too, also at the value itself: `lower/call-flows.ts` now gives the relation the lowered argument, and each rule of spec 007 §6 passes it down; (b) in a tagged union a build with another tag is none of the variant's.
  - F4: the rows asked for, both flag configurations, and rows for each neighbouring form. The rows whose other writer has the TYPE of the build (`secondWriterAlike`, `secondElementAlike`, …) are the ones that ask every writer; with `w: Nil` the flow of `w` alone is refused first. Translate test: field, element, update, function result and `push` rows for "xyz", "" and `undefined`, two more refused values.
  - EL-COMP-007 §6 no longer says "a record built at the flow itself"; the CCR-EL-410 row in `spec/README.md` says it too.
- Acceptance: `npx vitest run packages/front/test/nil-key-at-open-union.test.ts packages/translate/test/nil-key-at-open-union.test.ts` → exit 0 (inside the run of 74 files below). The admitted rows are red under the mutants "below: … by type only". `pnpm check`: deferred to the sentinel (§9.2), box left unticked.
- Cheap gates on the tree rebased onto 059e0a54c, each exit 0: `pnpm typecheck:packages`; `check-front-hygiene`; `check-plan`; `check-plan --touches-diff T-P6-297`; `check-registries`; `check-links`; `check-ccr`; `drt-mutation --check-fresh`; `--check` of gen-tsir-goldens, gen-corpus-lean and gen-loop-examples; check-steps 10, 11, 12, 13, 65, 66, 67, 70, 71-census-freshness, 71-tsir-determinism, 72, 73, 79, 82, 83, 84, 85, 88. `npx vitest run` of 74 files (every front or translate test that names `TSL-E305`, records with no tag, `exact.ts` or `call-flows`, and `vitest-projects`, `scale-bound`, `pipeline`) → exit 0, 3715 passed. One row, `variantsByType`, was put back after that run: the front test alone → exit 0, 294 passed; check-step 12 and `pnpm typecheck:packages` again → exit 0.
- Baseline-only: no full check run.
- Mutants (on `nil-key-at-open-union`, `deep-flow-relations` and `flow-relations-below` of front; mutation → killing rows, at most four), 77 killed:
  - below: fields by type only → recursiveBelow, twoFields, fieldBelow, argumentBelow
  - below: elements by type only → elementBuilt, memberBuilt, membersApart, elementsOfBuilt
  - below: result by type only → returnedBuild, returnedBelow, generated
  - below: first writer only → secondWriterAlike, elseWriterAlike, copiedAlike, textAlike
  - below: last writer only → firstWriterAlike, variantByType
  - visit without origins → sameBelow, sameBelowOrNone, sameBelowBesideText, sameBelowInList
  - visit: every build is one → twoFields
  - option target drops origins → sameBelowOrNone, leftOutOrNone, leftOutInArms, leftOutTagged
  - cond: then only → lastArm, sameBelowOrNone, choiceBelow, castBelow
  - cond: else only → firstArm, taggedArm, returned, takesEither
  - cond by type → sameBelowOrNone, leftOutOrNone, leftOutInArms, leftOutTagged
  - logic: left only → secondDefault
  - logic: right only → defaultBelow
  - logic by type → defaultFull
  - record builds by type → mergedAtUnion, copiedAtUnion, copiedRequired, sameBelow
  - array builds by type → elementBuilt, memberBuilt, membersApart, elementsOfBuilt
  - lambda by type → returnedBuild, returnedBelow, generated, takesCallback
  - when: then only → mergedElse, firstWriterAlike, elseWriterAlike, writtenOverOnce
  - when: else only → merged, mergedAtUnion, copiedAtUnion, firstArm
  - order not reversed → secondWriterAlike, elseWriterAlike, copiedAlike, textAlike
  - update without its base → copied, copiedOrNone
  - update: base after its fields → updatedOver
  - type nil ignored → local, param, nullKey, maybe
  - type nil always → copiedRequired, copiedUnion
  - written nil ignored → literal, shorthand, merged, mergedAtUnion
  - written nil always → mergedAtUnion, copiedAtUnion, copiedRequired, sameBelow
  - records beside primitives ignored → besideTextBelow, textAlike
  - nilKey: origins ignored → sameBelow, sameBelowOrNone, sameBelowBesideText, sameBelowInList
  - nilKey: type ignored → variantsByType
  - tuple: place ignored → membersApart, tuplesApart
  - tuple: place past a spread → memberAfterSpread
  - items: first only → secondElementAlike, joined, elementsSpreadAlike, pushedBelow
  - items: last only → firstElementAlike
  - items: spread shows nothing → elementsSpreadAlike
  - elements of an array type: place's → element, sameBelowInList, elementsSpread, elementsSpreadAlike
  - elements of a tuple type: none → memberSpread
  - result of a type: none → functionResult
  - returns: none → returned, returnedInBody, firstReturn, lastReturn
  - returns: first only → lastReturn
  - returns: last only → firstReturn
  - nilKeyBuilt silent → mergedAtUnion, copiedAtUnion, copiedRequired
  - nil: last writer only → lastArm, firstWriterAlike, choiceBelow, writtenOverOnce
  - nil: first writer only → firstArm, taggedArm, secondWriterAlike, elseWriterAlike
  - props are not certain → overriddenInside, writtenOverBelow, updatedOver
  - when: one arm is certain → firstWriterAlike, writtenOverOnce
  - spread writes nothing → copied, copiedAtUnion, copiedRequired, copiedAlike
  - primitive union target drops origins → sameBelowBesideText, besideTextBelow, leftOutBesideText, textBelow
  - tagged target drops origins → variantBelow, variantsApart, variantsByType
  - tagged source drops origins → leftOutTagged
  - tagged target: every origin → variantsApart
  - tags: inverted → variantsAlike, variantsApart
  - tags written ignored → variantsApart
  - cast by type → forced, castBuild
  - cast: the type below it → castName
  - cast: a nil below it is the type → forced
  - call: first reading by type → valuesOf, pushedFull, pushedFullBelow, joinedFull
  - call: extCall operands ignored → valuesOf, pushedFull, pushedFullBelow, joinedFull
  - call: libCall operands ignored → generated
  - call: argument by type → valuesOf, pushedFull, pushedFullBelow, joinedFull
  - call R1 by type → valuesOf, pushedFull, pushedFullBelow, joinedFull
  - call R2 parts by type → takesEither
  - call R4 by type → joinedFull, joinedBelow, takesList, takesListOfPair
  - call R5 tuple by type → takesPair
  - call R5 array by type → takesPairOfList
  - call R6 result by type → takesCallback
  - call R7 property by type → takesProperty
  - call R1 declared field by type → takesDeclared
  - call R7 index by type → valuesOf, valuesFull, takesIndexed
  - tags: unknown is another → variantByType
  - tags: none written is no tag → variantByType
  - call: second reading by type → frozen
  - call: any operand → generatedFrom
  - option source drops origins → castOption
  - items: spread by type → eitherSpread
  - other elements: none → takesIterable
  - props certain not passed on → writtenOverByArmsBelow
  - when: never certain → writtenOverByArmsBelow
  - Survivors, each equivalent: `elements of a tuple type: place ignored` (the member's own type is asked too, and it is that of the place); `primitive union source drops origins` (such a union has a primitive member, which is refused at a record anyway); `tags: unknown written ignored` (a member of a tagged union has a literal tag); `call: another start` and `call: another end` (two arguments of one call share neither).
- Regenerated artifacts: unchanged.
- Flakes: none.
- Deviations: touches +`packages/front/src/lower/call-flows.ts` on `main` before the edit (059e0a54c). No package suite was run (§9.2: the reviewer runs them once).
- Open: T-P6-344 (filed, 39bb3bd6f): the list a callback of `map` builds, and `new Map([[k, build]])`, are known by the type of the call and refused; `main` extracted them. The catalogue has no fact for it, so it is another cause. `writtenOver` (`{ a: 0, ...(c ? { b } : {}), b: "x" }`) is extracted and then has no translation (`TSL-E512`, located), as on `main`.

### 2026-12-26T15:20Z · wf192-rev-T-P6-297 · review → in-progress (changes requested)
- Reviewed 4def3230c (based on 059e0a54c, not rebased). F3 and F4 are closed: the walk goes down the build, every writer is asked, and no key was let through. Two defects in the code, both new with this diff.
- Findings:
  - [ ] **F5. The extractor hangs or runs out of memory on small recursive tagged unions that `main` extracts in 0.2 s.** The origins of a value are never made distinct. `fieldWriters` gives one writer for each record of a union that has the field, and the next step takes the records of each of those again, so the list is multiplied at every step down (4 variants: ×4 for each level). `originsKey` removes the repetitions from the KEY of the visit only, so the walk ends in theory and not in practice. It needs no build and no records with no tag: `export function f(x: A0): B0 { return x }`, two copies of the same types, no open record anywhere:
    ```ts
    export type A0 = { readonly k: "v0"; readonly left: A1 | undefined; readonly right: A0 | undefined } | { readonly k: "v1"; readonly body: A2 | undefined; readonly right: A1 | undefined } | { readonly k: "v2"; readonly left: A2 | undefined; readonly right: A0 | undefined } | { readonly k: "v3"; readonly body: A1 | undefined }
    export type A1 = { readonly k: "v0"; readonly left: A2 | undefined; readonly body: A2 | undefined } | { readonly k: "v1"; readonly right: A1 | undefined } | { readonly k: "v2"; readonly body: A2 | undefined; readonly left: A0 | undefined } | { readonly k: "v3"; readonly left: A2 | undefined }
    export type A2 = { readonly k: "v0"; readonly left: A2 | undefined } | { readonly k: "v1"; readonly body: A0 | undefined } | { readonly k: "v2"; readonly right: A0 | undefined; readonly body: A2 | undefined } | { readonly k: "v3"; readonly body: A2 | undefined; readonly left: A2 | undefined }
    // B0, B1, B2: the same with B for A. (Measured with one more field `readonly n: number` in each variant.)
    ```
    Measured: 15 such type sets (3 types of 4 to 6 variants, 2 fields each of 3 or 4 names, random), 13 not finished after 25 s, all 15 within 0.25 s on `main`. With 4 types of 8 variants, and with 6 of 12, Node dies with a heap overflow (`main`: 0.2 s and 2.1 s). A syntax tree has this shape. A chain of 10 types with 4 variants, not recursive: 6.4 s against 0.5 s.
    Fix, two parts, both tried by the reviewer:
    (a) origins are a set: remove the repetitions (a build by identity, a type by `typeKey`) in what `fieldOrigins`, `elementOrigins`, `resultOrigins` and `originsOf` return, not only in the key. Make the key the same for the same set in another order. This alone ends every case, but 5 types of 10 variants still take 1.0 s against 0.3 s and 6 of 12 take 4.9 s against 2.1 s, since one pair is met with many sets.
    (b) at a variant, an origin that is only the TYPE of a tagged union is that variant's record, not the whole union (`variantOrigins`: take the variants of the type apart, then filter by tag; the same where a tagged union flows into a record or into records with no tag, which now passes `origins` unchanged). Then a value nothing is known of is walked with its own types and has about the visits of `main`: all 15 sets 0.19 to 0.26 s, the chain 0.8 s, 5 of 10 0.8 s, 6 of 12 3.5 s.
    With (a) in `fieldOrigins` and (b) in `variantOrigins`, the 351 tests of `nil-key-at-open-union` (both), `deep-flow-relations` and `flow-relations-below` pass, and the reviewer's probe file answers the same.
    Row: the type set above, extracted; the mutants that drop (a) and (b) must be killed. A count of the visits or of the origins is a better measure than a time.
  - [ ] **F6. A library argument in parentheses or below `satisfies` is judged by its type.** `libraryCallFlowRefusal` finds the lowered operand by the span of the argument, but the lowering drops `( )` and `satisfies` and gives the span of what is inside. No operand matches, and the build is refused `TSL-E305`; `main` extracts all four, and the same forms are right at a flow that is no library call (`[({ a: 0, … })]`):
    ```ts
    xs.push(({ a: 0, ...(b !== undefined ? { b } : {}) }))
    xs.push({ a: 0, ...(b !== undefined ? { b } : {}) } satisfies U)
    xs.push((c ? { a: 0, ...(b !== undefined ? { b } : {}) } : { a: 1 }))
    us.concat(([{ a: 0, ...(b !== undefined ? { b } : {}) }]))
    ```
    Fix: take the span of the argument without its parentheses and `satisfies` (tried: all four are extracted, `xs.push((w))` with `w: Built` and `xs.push(({ a: 0, b }) satisfies U)` stay refused). `as const`, `as Built`, `as U` and `!` already work. Rows for the four admitted and the two refused.
- Accepted: the deviation (`call-flows.ts` in the touches); `writtenOver` checked, the emitted text of this branch and of `main` is identical, both with the located `TSL-E512`; T-P6-344 is another cause. The spec text is right.
- Acceptance: `npx vitest run packages/front/test/nil-key-at-open-union.test.ts packages/translate/test/nil-key-at-open-union.test.ts` → exit 0, 297 passed.
- Cheap gates, each exit 0: `pnpm typecheck:packages`; `check-front-hygiene`; `check-plan`; `check-plan --touches-diff T-P6-297` (17 paths, all inside); `check-registries`; `check-links`; `check-ccr`; no tracker in the diff.
- Mutants of the reviewer, on `nil-key-at-open-union`, `deep-flow-relations` and `flow-relations-below` of front, 14 of 14 killed: visit without origins; every build one number; a nil below a cast taken as the type; `when` certain with one arm; a written field not certain; `variantOrigins` off; a field below by type; the place of a tuple past a spread; `nilKeyByType` without the open record; `nilKeyBuilt` silent; the library argument by type; the second reading by type; the constituents of an argument by type; the first operand that starts before the argument.
- Probes: 65 functions against `main` (library calls, `satisfies`, casts, tags written by a choice, a cast or a spread, `async`, callbacks, tuples, dictionaries, defaults, constructors). Nothing was let through that should be refused. The wrong refusals that are this rule's are F6. An array of 3000 builds and 40 spreads in one another take the time they take on `main`.
- Not run: the pre-merge gate (only for an approval, §9.2). Baseline-only: no full check run.

### 2026-12-26T16:42Z · wf195-impl-T-P6-297 · in-progress → blocked (F5 and F6 fixed; ready for review, the merge waits on T-P6-293)
- **Blocked on:** `packages/translate/test/fixtures/unsound-programs/expected-failures.json` (T-P6-309, new on `main`) lists eight programs of `s03.ts` under T-P6-297. They are right on this branch, so `unsound-programs.test.ts` and check-step 89 fail until the list loses them in this merge. T-P6-293 is active and holds that file (§6 step 3 (c)), so it is not edited. **Unblocked** when T-P6-293 is done: add the file to the touches on `main`, delete the key `"T-P6-297"` with its eight rows, rebase. Tried in the worktree and restored: `unsound-programs.test.ts` then passes (16 of 16). The code can be reviewed now.
- Took the task over from wf192-impl-T-P6-297 (owner set on `main`).
- [x] **F5.** `ownership/exact.ts`:
  - (a) Origins are a set: `originsOf`, `fieldOrigins`, `elementOrigins` and `resultOrigins` give each type and each build once (`distinct`).
  - The visit key is one origin, not the set of them (`RelatedPairs.unasked`), so order cannot matter. What the walk finds for several origins is what it finds for one of them, so an origin already asked of a pair is dropped and only new ones go down. The visits are at most pairs times origins, where a key made of the set could meet a pair once for each subset. The comment gives the argument that both are finite.
  - (b) `variantOrigins` takes the type of a tagged union apart: at a variant only its own record stays, into a tagged union, a record or records with no tag.
  - Same cause, found on the way: the record of a variant leaves its tag out, so a narrowed variant showed no tag and was kept at every variant (`narrowedApart` was refused). `fieldWriters` now reads the tag from the union (`variantTags`).
- [x] **F6.** `lower/call-flows.ts` `loweredNode`: the place of an argument is that of what its parentheses and `satisfies` hold, at any nesting. Four admitted rows, two refused, and one for both nested.
- Rows: `recursive/input.ts` (the set of the review; 4 types of 8 variants; 6 of 12; a union into a record), each extracted, with the visits counted: as many as the pairs of types for a value nothing is known of.
- Times, ms, `main` / this branch: `recursive/` (all sets in one program) 1168 / 1029; 15 random sets of 3 types with 4 to 6 variants 164 to 242 / 166 to 215; 5 of 10 312 / 314; 6 of 12 1224 / 1163.
- Differential: 60000 random programs of types, builds and flows; the walk and a copy of it whose visit key is the whole sorted set agree on refused or not for all (20974 refused, 39026 not).
- Acceptance:
  - `npx vitest run packages/front/test/nil-key-at-open-union.test.ts packages/translate/test/nil-key-at-open-union.test.ts`, with `deep-flow-relations` and `flow-relations-below` → exit 0, 382 passed (351 before, 31 rows added). Run again on the final tree with `vitest-projects`, `scale-bound`, `pipeline` and `unsound-programs`: 474 passed, 1 failed, the list above.
  - `pnpm check`: deferred to the sentinel (§9.2), box left unticked.
- Mutants on the front test, 20 of 21 killed (mutation → killing row):
  - distinct off → what a field may be is a set
  - distinct: builds by type → copiedAlike, defaultBelow, firstArm
  - visit: the pair alone → sameBelow, twoFields
  - visit: always new → the walk does not end (stopped at 120 s)
  - visit: the pair no visit of its own → the counts of A0, C0, E0
  - visit: every origin followed again → a value of many origins
  - builds one number → lastArm, twoFields, variantsAlike
  - variant narrowing off, tagged target → narrowedApart, variantsApart, the counts
  - variant narrowing off, record target → the count of G0 into Link
  - union not taken apart; all its variants kept → the counts
  - another discriminant read as this one → a variant of a union with another discriminant
  - an unknown tag is none → tagUnknown
  - any tag → narrowedApart, variantsApart
  - variantTags off → narrowedApart; of any tag field → what a field may be is a set
  - parentheses not dropped → joinedInParens, pushedFullInParens; `satisfies` not dropped → pushedFullSatisfies; one level only → pushedInBoth; none → all five
  - Survivor, equivalent: the tag of a variant looked up over all declarations instead of read from the union at hand. Same answer, slower.
- Cheap gates, each exit 0, on the tree before the last rebase (that one brought plan commits and the import fix of T-P6-309): `pnpm typecheck:packages` (again on the final tree); `check-front-hygiene`; `check-plan`; `check-plan --touches-diff T-P6-297`; `check-registries`, `check-links`, `check-ccr`; `--check` of gen-tsir-goldens, gen-corpus-lean and gen-loop-examples; `drt-mutation --check-fresh`; check-steps 10, 11, 12, 13, 65, 66, 67, 70, 71 (both), 72, 73, 79, 82, 83, 84, 85, 88; 57 test files of front and translate that pin `TSL-E305` or the relation, 3233 passed. Not green: check-step 89, see *Blocked on*.
- Rebase: `spec/README.md` (now 1.419) and EL-COMP-008 (now 1.126) conflicted in the append-only cells; both entries kept.
- Baseline-only: no full check run. Regenerated artifacts: unchanged. Flakes: none.
- Open: T-P6-348 (filed, dfbacfdd0): `holdsUnknown` walks a declaration again on every path. A chain of 10 unions of 4 variants takes 135 s on `main`, 8 types of 16 variants 379 s. Another cause and another file; with it mended in a trial, this branch takes 0.2 s and 0.4 s for the two.

### 2026-12-26T16:47Z · wf197-impl-T-P6-297 · claimed → review (rebased, the shared list lost its key)
- Took the task over from wf195-impl-T-P6-297 (owner set on `main`, 3ff217247). F5 and F6 are as that entry says; no source or test of them changed in this round.
- Did: rebased onto 3ff217247; deleted the key `T-P6-297` with its eight programs of `s03.ts` from `packages/translate/test/fixtures/unsound-programs/expected-failures.json`. No other key is touched.
- Rebase: `spec/README.md` and EL-COMP-008 conflicted in the append-only cells. Both entries kept, this task's renumbered to 1.420 and 1.127. The added and removed lines of `packages/`, `fixtures/` and `vitest.config.ts` are the same before and after the rebase. Task file: that of `main`, then the entries of the branch, so the orchestrator's entry of 16:43Z stands above the older ones.
- Acceptance:
  - `npx vitest run packages/front/test/nil-key-at-open-union.test.ts packages/translate/test/nil-key-at-open-union.test.ts`, in one run with `unsound-programs`, `unsound-programs-open-tasks`, `constant-held-function-call`, `deep-flow-relations`, `flow-relations-below`, `vitest-projects`, `scale-bound` and `pipeline` → exit 0, 10 files, 481 passed.
  - Mutants: not run again, the rule and its tests are unchanged (20 of 21 killed, one equivalent, entry above).
  - `pnpm check`: deferred to the sentinel (§9.2), box left unticked.
- Cheap gates on the rebased tree, each exit 0: `pnpm typecheck:packages`; `check-front-hygiene`; `check-plan`; `check-plan --touches-diff T-P6-297`; `check-registries`, `check-links`, `check-ccr`; `--check` of gen-tsir-goldens and gen-corpus-lean; `drt-mutation --check-fresh`; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` with the static steps of §9.2 rule 3 and `89-unsound-programs` (red in the entry above, green now).
- Baseline-only: no full check run. Regenerated artifacts: unchanged. Flakes: none.
- Deviations: none.
- Open: none new (T-P6-298, T-P6-344 and T-P6-348 are filed).
- Next: T-P6-293 is active in the same list; on a conflict each side keeps the removal of its own key.

### 2026-12-26T17:17Z · wf197-rev-T-P6-297 · review → in-progress (changes requested)
- Reviewed ac97b6f9f, rebased without conflict onto f5f3b58e3. F5 and F6 are closed; the rule, the list and the spec text are right. One defect in the code, found by the pre-merge gate. It goes back because the rule of §9.2 leaves only test rows and comments to the reviewer.
- Findings:
  - [x] **F7. `writtenBy` spreads an array whose length follows the program into a call.** `packages/tsir/test/spread-calls.test.ts` (T-CHK-16) is red on the branch and green on `main`: `packages/front/src/ownership/exact.ts:1139` `writers.push(...fieldWriters(…))` and `:1142` `writers.push(...arms.flatMap(…))`. Each element goes on the stack, so a long enough list throws `RangeError`. Fix: `pushAll(writers, …)` of `@ts-lean/tsir` at both, with its import. Do not add the two calls to `BOUNDED`: nothing bounds the number of writers. Tried by the reviewer and taken back: `spread-calls`, `nil-key-at-open-union` (both), `deep-flow-relations` and `flow-relations-below` pass (396), typecheck exits 0.
- Added by the reviewer (85219ebf2), each kills a mutant that had survived:
  - "a place no origin shows is still related by the types" → `unasked` ends the walk where no origin is left, also at a first visit.
  - `booleansApart` admitted, with `booleansAlike` refused beside it → a boolean tag read as unknown in `tagsOf`.
- Mutants of the reviewer on the front test, 23: 22 killed (two of them by the rows above), 1 survivor, equivalent (the tag of a variant looked up over all declarations; the implementer's entry lists it). Killed: `unasked` gives every origin again, gives none at a pair it met; `distinct` off; a union not taken apart; an unknown tag excluded; another discriminant read as this one; `variantTags` of any tag field; a partly unknown tag accepted; nil kinds only by option; an optional field of a closed record let through; fields below by type; variants of a source union not filtered; a closed target asked; one certain arm enough; a spread writes nothing; `loweredNode` without recursion, `satisfies` or parentheses; operands of an `extCall` dropped; constituents without origins.
- Probes: 26 functions (recursion through a tagged union, a merge in the other order, the test inverted, reassignment, destructuring, a default parameter, `for…of`, `Object.assign`, `b!`, `unknown`, `void` and generic members). No key was let through and no admitted form was lost.
- Acceptance: `npx vitest run packages/front/test/nil-key-at-open-union.test.ts packages/translate/test/nil-key-at-open-union.test.ts packages/translate/test/unsound-programs.test.ts` → exit 0, 344 passed.
- Pre-merge gate on 85219ebf2, each exit 0 except the last line:
  - `heavy.mjs --kind suite` of `packages/front` and of `packages/translate` (4574 passed).
  - The static steps of §9.2 rule 3; check-steps 53, 71 (both), 72, 73, 88, 89-unsound-programs; the source guards; `scale-bound` and `pipeline`; the digest row of `verify.test.ts`.
  - `typecheck:packages`; `check-front-hygiene`; `check-plan`; `--touches-diff`; `check-registries`, `check-links`, `check-ccr`; `drt-mutation --check-fresh`; `--check` of the goldens, the corpus and the loop examples. No tracker in the diff.
  - **exit 1**: the eight pinned files (`vitest-projects`, `spread-calls`, …), 1 failed (F7), 311 passed.
- Next: fix F7, run the eight pinned files and the task's tests again. `main` has moved since (T-P8-01); the next review repeats the suite of `packages/front` on the fixed code.
- Baseline-only: no full check run.

### 2026-12-26T17:21Z · wf197-impl-T-P6-297 · in-progress → review (F7 fixed)
- Did: `writtenBy` (`packages/front/src/ownership/exact.ts`) adds its writers with `pushAll` of `@ts-lean/tsir` at both places. `BOUNDED` is unchanged. These two were the only calls with a spread argument the branch adds; `spread-calls` reads every package source and finds no other.
- Acceptance, each exit 0:
  - `npx vitest run packages/tsir/test/spread-calls.test.ts packages/front/test/nil-key-at-open-union.test.ts packages/translate/test/nil-key-at-open-union.test.ts packages/translate/test/unsound-programs.test.ts` with `deep-flow-relations` and `flow-relations-below` → 6 files, 412 passed
  - the eight pinned files, `npx vitest run tests/vitest-projects.test.ts packages/tsir/test/spread-calls.test.ts tests/mutation-scope.test.ts tests/t-p5-08-adapter-boundary.test.ts packages/tsir/test/version.test.ts packages/tsir/test/form-migration.test.ts packages/translate/test/sourcemap.test.ts packages/front/test/adapter-effect.test.ts` → 312 passed
  - `npx vitest run tests/*guard*.test.ts packages/*/test/*guard*.test.ts packages/cli/test/scale-bound.test.ts packages/cli/test/pipeline.test.ts` → 16 files, 337 passed
  - `pnpm typecheck:packages`; `node scripts/check-front-hygiene.mjs`; `node scripts/check-plan.mjs`; `node scripts/check-plan.mjs --touches-diff T-P6-297`; `node scripts/drt-mutation.mjs --check-fresh`; `--check` of gen-tsir-goldens, gen-corpus-lean and gen-loop-examples
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` with the 17 static steps of §9.2 rule 3 and 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions → all steps passed
- Mutations, 4 of 4 killed:
  - `writers.push(...fieldWriters(…))` put back → `spread-calls`, "every call that still spreads an array is listed as bounded"
  - `writers.push(...arms.flatMap(…))` put back → the same test
  - the writers of a spread source dropped → 12 rows of the front `nil-key-at-open-union` test, `copiedAtUnion` among them
  - the writers of the arms dropped → 24 rows of the same test, `copiedRequired` among them
- Not run: the whole package suites (the reviewer's, §9.2) and `pnpm check` (deferred to the sentinel, §9.2).
- Next: `main` has moved; `git merge-tree` with it shows no conflict. The branch is not rebased here.

### 2026-12-26T18:50Z · wf197-rev-T-P6-297 · review → done (approved)
- F7 is closed: `writtenBy` adds its writers with `pushAll`, in the same order as before, and `BOUNDED` has no new entry. The rest of the code is what the entries above reviewed. No finding is open. The missing rebase and the attribution lines of the commit are accepted.
- Rebased four times, since `main` moved (T-P8-01 and T-P6-310, T-P6-295, T-P6-340 and T-P6-315, T-P6-324). Only `spec/README.md` and EL-COMP-008 conflicted, in the append-only rows: this task's are now 1.424 and 1.128. The lines the branch adds and removes in `packages/`, `fixtures/` and EL-COMP-007 are the same before and after.
- Acceptance: `npx vitest run packages/front/test/nil-key-at-open-union.test.ts packages/translate/test/nil-key-at-open-union.test.ts packages/translate/test/unsound-programs.test.ts` → exit 0, 349 passed.
- Mutants of the reviewer at `writtenBy`, 8 of 8 killed: each of the two spreads put back → `spread-calls`; the writers of a spread source dropped → 12 rows of the front test; of the arms dropped → 24; the first arm only → 4; the second only → 20; one certain arm enough → 4; the sources read in the other order → 16.
- Pre-merge gate, each exit 0:
  - `heavy.mjs --kind suite` on the tree rebased onto f1a560053: `packages/front` 11421 passed (record f45f2ebb54087e36), `packages/translate` 4598 passed (record 33b59491a8c2976f).
  - After T-P6-340 and T-P6-315: `packages/tsir`, the tests of `JSON`, of the built-ins and of the axiom scan, 11289 passed.
  - After T-P6-324, on the tree rebased onto 499e294e2: the 137 front and translate files that name `switch`, `deep-flow-relations`, `flow-relations-below` and `false-theorems`, 3413 passed; the 17 static steps of §9.2 rule 3; check-steps 53, 71 (both), 72, 73, 88, 89-unsound-programs; the source guards, 267 passed; the eight pinned files, 312 passed; `scale-bound` and `pipeline`, 70 passed; the digest row of `verify.test.ts`; `typecheck:packages`; `check-front-hygiene`; `check-plan`; `--touches-diff`; `check-registries`, `check-links`, `check-ccr`; `drt-mutation --check-fresh`; `--check` of the goldens, the corpus and the loop examples.
  - After T-P6-348 (the search for an unknown), before the merge: its tests, this task's, the pinned files, the typecheck, hygiene, golden and static checks again. The merge script stops at the first that is not 0.
- R4: the generators change nothing. No tracker in the diff.
- Baseline-only: no full check run (§9.2). Flakes: none.
