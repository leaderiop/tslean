---
id: T-P6-297
title: "An own key that holds `undefined` or `null` is lost where a record flows into a union of records with no tag, so the `in` test gives another answer than Node"
phase: P6
lane: front
status: claimed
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
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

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
