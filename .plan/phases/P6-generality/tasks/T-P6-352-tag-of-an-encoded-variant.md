---
id: T-P6-352
title: "The DRT gate reads a returned `{ _tag: \"Q\", v: 1 }` as the variant `A` its type says: a wrong tag, or none, is agreement"
phase: P6
lane: drt
status: done
owner: obj-O1
claimed_at: 2026-12-27T01:42Z
size: S
priority: critical-path
depends_on: [T-P6-340, T-P6-277, T-P6-305]
human_gate: null
touches:
  - "tests/check-builtin-ids.test.ts"
  - "packages/tsir/src/value.ts"
  - "packages/smt/src/reify.ts"
  - "packages/smt/test/reify.test.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/compare.ts"
  - "packages/tsir/test/tag-of-an-encoded-variant.test.ts"
  - "packages/tsir/test/literal-tag-unions.test.ts"
  - "packages/drt/test/tag-of-an-encoded-variant.test.ts"
  - "packages/cli/test/drt-tag-of-an-encoded-variant.test.ts"
  - "packages/cli/test/fixtures/tag-of-an-encoded-variant/**"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - ".reports/tsl/drt/mutation.json"
  - "scripts/drt-mutation.mjs"
  - "scripts/drt-mutation.d.mts"
  - "scripts/check-steps/86-drt-mutation-fresh.mjs"
  - "tests/drt-mutation-fresh.test.ts"
  - "tests/drt-mutation-post-state.test.ts"
  - "spec/process/definitions-of-done.md"
  - "vitest.config.ts"
  - "fixtures/README.md"
  - "packages/translate/test/recorded/20fea8f3e52bfeb0dcf59c8ec8e8f4308c2b919503f3d771834a02ac0143c088.json.gz"
  - "packages/translate/test/recorded/f659cb22d610ca654b602dc7e87cfdae15669ff20734a6f1226e414200767ce7.json.gz"
  - "packages/translate/test/recorded/requests/cli/drt-tag-of-an-encoded-variant.json"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-429
---

# T-P6-352 — the tag of an encoded variant

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf196-impl-T-P6-340, from its survey of what else builds a program record. **A divergence the DRT gate does not see**, so a false `TESTED` where the translation of a tag is wrong.

## Goal
A JavaScript value is encoded at the type of a variant only if it has the tag of the variant. Any other value is no value of the type, as at the union.

## Why
```ts
type A = { readonly _tag: "A"; readonly v: number }
type U = A | { readonly _tag: "B"; readonly v: number }
export function made(t: string): A { return JSON.parse(JSON.stringify({ _tag: t, v: 1 })) as A }
```
`ValueCodec.encode` (`packages/tsir/src/value.ts`) checks the tag of a value at `U` ("unknown tag "Q" of union U"). At `A`, and at a record with a field of type `A`, `encodeRecordAt` reads the fields the TSIR record declares, and the tag is none of them: `{ _tag: "Q", v: 1 }`, `{ v: 1 }` and `{ _tag: "A", v: 1 }` are all `{"rec":[["v",{"int":"1"}]]}` (measured on `main` at 9118b41c3). `packages/drt/src/run.ts#captureNode` encodes Node's result with it, and so the gate compared `made("Q")` with the variant `A` of Lean and saw no difference, until T-P6-340 made Lean fail there. The next such fault would be hidden too.

## Read first
- `packages/tsir/src/value.ts`: `encodeRecordAt`, the case `union` of `encodeAtPath`, `inhabits`
- `packages/drt/src/run.ts`: every `encodeAt`, and what the gate does with a value that has no encoding
- `packages/translate/src/expr.ts`: `recordTags` (the tags a reader takes from a type); the codec needs those of a variant only, a literal field is compared already

## Instructions
1. Red first: the three values above at `A`, in a field, an option, a list, a tuple and a map, a boolean tag, and a record that is a variant of two unions. In the gate: a function whose Lean result is made to be the variant where Node has another tag must be a divergence.
2. Compare the tag in `encodeRecordAt`, for every caller. The encoding itself does not change.
3. Say what each caller of `encodeAt` does with the new failure. A result of Node that is no value of its type must not be skipped silently.

## Acceptance criteria
- [x] `npx vitest run packages/tsir/test/tag-of-an-encoded-variant.test.ts packages/drt/test/tag-of-an-encoded-variant.test.ts` → exit 0, red before the change
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The Lean side of the codec: the encoded record holds no tag to compare.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T02:50Z · obj-O1-277 · note for the rebase over T-P6-277 (asked by the orchestrator)
- `buildRecordAt` in `packages/drt/src/arbitrary.ts` has two changes that git merges cleanly but that meet in meaning: T-P6-277 draws an optional field absent, present, or present as `undefined`, and this task then gives the record its tag. If the tag property itself is optional, or the variant has an optional field, both must hold: this task needs a test that draws such a variant after its rebase.

### 2026-12-27T02:05Z · obj-O1 · claimed → review
- Did: **rule: a value is of a variant only if it has the tag of the variant, wherever it is read, made or drawn at the record of that variant.** `tagsLeftOut` (`packages/tsir/src/value.ts`) gives the tags a record leaves out; `encodeAtPath` compares them at a record (at a union the tag was compared already), `decodeChecked` gives them back. `packages/drt/src/arbitrary.ts` draws them, `packages/drt/src/compare.ts` allows them as fields. No encoding of a value of its type changes. EL-COMP-009 revision 1.37 §4, CCR-EL-429.
- The gate was wrong in both directions. A wrong model agreed: `other-tags.ts` run against the oracle of `input.ts`, with the tag `"B"`, `true` or none where Lean has `A` or `false`, agreed for 6 of 7 functions; all 7 diverge now. A right model diverged: Node was called with a variant that had no tag, 10 of 23 right functions (`tagOf`, `widened`, …); all 23 agree now, 920 cases.
- Callers of `encodeAt` on the new failure. `drt/src/run.ts` `makeCase`: the argument is ill-typed, a harness failure. `captureNode`: a result or a thrown value is `unencodable`, a divergence; an argument after the call is a mutation the model does not have. `drt/src/effect-gate.ts` and `effect.ts`: ill-typed input, or `unencodable` output. `drt/src/probe.ts`: the argument has no form, and it is said. `cli/src/commands/analyze.ts` `showValue`: falls back to the untyped encoding, which shows the wrong tag. None skips it.
- Acceptance:
  - `npx vitest run packages/tsir/test/tag-of-an-encoded-variant.test.ts packages/drt/test/tag-of-an-encoded-variant.test.ts` → exit 0, 12 and 14 passed. Red on the old sources with the end-to-end test: 17 of 26 failed (before the last two tests of `packages/drt` were added).
  - `npx vitest run packages/cli/test/drt-tag-of-an-encoded-variant.test.ts` → exit 0, 2 passed.
  - the 85 test files that read the codec → exit 0, 1145 passed; after the last change of `arbitrary.ts`, the 38 files that draw or run the gate → exit 0, 453 passed.
  - `node scripts/run-check.mjs --step 80-drt-pr` → exit 0, 27604 cases, the pin unchanged. Steps 10, 11, 12, 13, 70, 83, 84, 85, 86 → exit 0. `pnpm typecheck:packages` → exit 0. `node scripts/record-tsir.mjs --check` → exit 0, 402 recordings. The three spec checks → exit 0.
  - `node scripts/compare-outputs.mjs` → exit 0: `0 of 616 programs changed (outcome 0, TSIR 0, Lean 0); 1 new, 0 gone; 1 without an end on both sides; 1 with an error thrown on both sides`. Run before the last change of `drt/src/arbitrary.ts`, which neither the front end nor the translator reads.
  - `pnpm check` → deferred to the sentinel (§9.2).
- Probes: 17 hand mutants, all killed: no comparison, by text, a missing tag passes, the first tag only, three of the message and the path, decode without the tag, no filter, an unknown table taken for "no variant", four of the drawing, a variant without a finite value, the tag not allowed, a union walked without its variant. "The smallest value without its tag" survived once `variantArb` was added; a case at depth 0 kills it. Neighbours run in Node and Lean, all agree: another module than the union's, generic variants, async, a class field, a list, a constant, a union in a variant.
- Regenerated artifacts: one new recording, of the new test.
- Flakes: none.
- Deviations: (0) the two files of the new recording were added to the touches by a plan commit (§6.3) after the work. (1) taken before T-P6-262, whose files T-P6-388 holds. (2) The whole suites of `packages/tsir` and `packages/drt` were run once, early.
- Open: two variants of one union can share a record (inline types with the tags `"a"` and `"A"`, T-P6-305). Read at that record alone no value has both tags, so the gate reports a harness failure and never agreement, until T-P6-305 gives each its record. Before, such a function diverged. T-P6-277 (blocked) has `value.ts` and `arbitrary.ts` in its touches too and rebases over this.
- Next: T-P6-262, after T-P6-388.

### 2026-12-27T02:17Z · obj-O1-rev-1 · review → in-progress (changes requested, not merged)
- Reviewed: 96ef8fba6, every run below on that tree. The rule is right and closes the false agreement. Two right programs change for the worse, so it does not merge before findings 1 and 2 are answered.
- **Finding 1 (blocks): a right model now diverges, which agreed before.** Two inline unions of one module that differ in the name of the tag only share their records on `main`, so `tagsLeftOut` asks for the tags of both:
  ```ts
  export function kindOnly(x: { readonly kind: "a"; readonly v: number } | { readonly kind: "b"; readonly v: string }): { readonly kind: "a"; readonly v: number } | undefined { return x.kind === "a" ? x : undefined }
  export function typeU(x: { readonly type: "a"; readonly v: number } | { readonly type: "b"; readonly v: string }): string { return x.type }
  ```
  `kindOnly`: 40 of 40 agree at c89cc9bb7; here 15 diverge, `$.type: expected the tag "a" of the variant RecordA-…, got a undefined`. A function that only stands beside it decides the verdict. The tags `"a"` and `"A"` of one inline union do the same: `low(x: {t:"a";v} | {t:"A";v}): {t:"a";v} | undefined` (15 diverge), `made(v): {t:"a";v}` (40 diverge), `num(x: {t:"a";v})` (40 harness failures); all three agreed 40 of 40 before. So the *Open* line above is wrong twice: such functions agreed before, and most are now a divergence, not a harness failure.
  The cause is the shared record, T-P6-305. With the three source files of this branch over tsl/O5-one-type-of-a-union (26b79611a) all of these agree, and so do 49 other functions. **Fix: merge after T-P6-305**; put `kindOnly` with `typeU` and `low`, `made`, `num` in the end-to-end test; the unit test that pins "nothing is a value of that record alone" then holds for a TSIR written by hand only, and must say so. Do not accept "one of the tags" instead: `{t:"A"}` would agree at `{t:"a"}`.
- **Finding 2 (blocks): a third place makes a variant without its tag.** `packages/smt/src/reify.ts` (`decodeModelValue`, `defaultOf`) builds the arguments of a counterexample from the fields of the record. `//@ ensures __result !== 4` on `bad(a: A) { return a.v === 3 ? 4 : a.v }`, run by `analyze --project`: REFUTED with `lean: agree` at c89cc9bb7, REFUTED with `lean: skipped, argument a ($._tag): expected the tag "A" of the variant UA, got a undefined` here. So the Lean side of every counterexample at a variant is lost, and Node still runs on a value no program has. The entry above names the message, not that every such replay gets it. **Fix:** give the tags there with `tagsLeftOut` (the state there holds a resolver by id only, and needs the table), add the file to the touches, and a test that the Lean side of such a row is not skipped.
- **Finding 3 (small, a TSIR written by hand only): at a union the other tags of the variant are neither compared nor given back.** `Io` in `P` by `kind` and in `S` by `side`: `{kind:"io",side:true,e:1}` encodes at `P` and not at `Io`; `decode` at `P` gives `{kind:"io",e:1}`, which is no `Io`. Spec §4 asks for the tag "for each union that has the record". No record of the 437 recorded programs, nor of the 386 of T-P6-305, has two tags. After T-P6-305, compare and give them at the union too, or say in §4 that the union names one.
- Wrong models: 9 kinds of tag (missing, another type, null, another value, not enumerable, inherited, a getter, a `String` object, an extra key) in 25 functions (alone, list, option, map, plain object, field, tuple, async, thrown, callback result, recursive, generic, one-variant union, interface used alone, an argument changed by the call). Eight kinds: 25 of 25 diverge, each right; before, 14 agreed for missing, another type, null, another value and not enumerable. The extra key agrees at a result, which is right (T-P6-69).
- Right models: 37 functions, 1480 cases, all agree; 3 diverged before. The author's before and after is reproduced: 13 of 23 right and 6 of 7 wrong agreed at c89cc9bb7; 23 and 0 here.
- Callers of `encodeAt`, `encode` and `decode`: searched in `packages/*/src` and `scripts`; none skips the check. The tables come from `programTypeTable`, by module or by program; a record is in the module of its union, so both know the tag.
- Draws: 3135 records and unions of all recordings, 20 values each at one seed, old against new: the encodings are the same, and no new value fails to encode.
- Mutants: 19 of mine, 18 killed by the two unit files, the last (a union is not walked by `recordParts`) by `compare.test.ts`, `record-class-instances.test.ts` and `literal-tag-union-arbitrary.test.ts`.
- Acceptance: the two unit files and the end-to-end file → exit 0, 28 passed. Not run, since it does not merge: the suites, step 80, `record-tsir --check`, the static steps. All of them are due on the tree rebased over T-P6-305; `compare-outputs` too, because `value.ts` then stands on other records.
- Next: obj-O1, after T-P6-305 is on `main`.

### 2026-12-27T03:40Z · obj-O1 · in-progress (findings answered, waits for T-P6-305)
- **Corrections of the entry of 02:05Z.** (1) Its *Open* line is false: a function at a record two inline unions share agreed before this change, and with it on `main` most of them diverge, not fail in the harness. So this task depends on T-P6-305. (2) `showValue` in `analyze.ts` was not the only effect there: every counterexample at a variant had lost its Lean side, because `reify.ts` made the variant with no tag.
- Finding 1: `kindOnly` beside `typeU`, and `low`, `madeLow` (the reviewer's `made`), `num` are in the end-to-end test. The unit test at a shared record says that only declarations written by hand have one.
- Finding 2: `recordValue` (`packages/smt/src/reify.ts`) makes every record of a counterexample, read from the model or by default, with `tagsLeftOut`. Searched again for a variant made from nothing: `packages/{smt,drt,tsir,cli}/src` and `scripts`, every read of the fields of a record and every `Object.fromEntries`. The others decode with the codec (`drt/src/run.ts`, `effect-gate.ts`), copy a whole value (`correlate`), or are not values of the program.
- Finding 3: **after T-P6-305 no record has two tags**, so §4 says that a record has one tag whichever union has it, and `programTypeTable` throws on a program with a record that is a variant by two. Comparing the tag of another union at a union would refuse the declarations of `packages/tsir/test/literal-tag-unions.test.ts`, which share a record. On the merge with T-P6-305, all 388 recorded programs pass the check.
- `ofSides` leaves the right functions of the end-to-end test and `ofKinds` enters: T-P6-305 leaves `kind` out of the record of `Io` and not `side`, so the translator now refuses the first (TSL-E500) and accepts the second.
- Evidence, on a scratch merge of this branch with tsl/O5-one-type-of-a-union (26b79611a): `npx vitest run packages/cli/test/drt-tag-of-an-encoded-variant.test.ts` → exit 0, 3 passed; the four unit files → 78 passed; 4 hand mutants (no tags, none by default, none from the model, a check for more than two) → all killed.
- Not done here: the recording of the end-to-end test, which can be made only over T-P6-305. This branch alone is red there.
- Next: after T-P6-305 is on `main`: rebase, record, `compare-outputs`, status review.

### 2026-12-27T03:55Z · obj-O1 · in-progress (finding 3 taken back, finding 2 finished)
- The coordinator changed the order: T-P6-277 merges first, then the slice of O5 with T-P6-305, then this task. The record of a type may then leave out several properties, one for each required literal. So what the entry of 03:40Z says of finding 3 is withdrawn: `programTypeTable` does not refuse a record with two tags, and its test and the sentence of §4 are gone. **Finding 3 is open**, and is answered against the final rule of EL-COMP-018.
- Every place that reads, makes or draws a record at itself asks `tagsLeftOut`, which gives a list, so several properties are one change there. The two places that name one tag are the case `union` of `encodeAtPath` and of `decodeChecked`.
- Finding 2 is finished: `reify.ts` gives every property that is left out; its unit test has a record that leaves out two.
- After the rebase: read `buildRecordAt` (`packages/drt/src/arbitrary.ts`) as a whole, since T-P6-277 changes its loop and this task its last line, and git merges the two silently; test that a variant with an optional field is drawn absent, present and present as `undefined`, each with its tag. Look again at `ofSides` and `ofKinds` in the end-to-end test.

### 2026-12-27T04:20Z · obj-O1 · in-progress (finding 3 answered by the final rule)
- The rule of the slice of O5 (coordinator): an object type that no declaration names leaves out every required property whose type is one string or boolean; TSIR says each by a union of one variant. So a record may have several constants, at a union too.
- **Finding 3 is fixed, not narrowed.** At a union the tag tells the variant, and `encode` compares every other constant of its record, and `decode` gives it back (`checkLeftOut`, `tagsBeside`, `withTags` in `value.ts`). The generator, the walk of the declared fields and the counterexample had them all already, by `tagsLeftOut`. §4 of EL-COMP-009 says so.
- `packages/tsir/test/literal-tag-unions.test.ts` declared two unions by two tags over one record and gave values with one tag, which are now no values. The second union has records of its own there; every assertion is as it was.
- The end-to-end test has `madeIo`, `sameIo`, `asSides` with a wrong second constant, and `ofSides` is back.
- Landing: on top of the branch of O5, merged right after it.

### 2026-12-27T11:02Z · obj-O1 · in-progress → review (on top of tsl/O5-one-type-of-a-union at f70bab1e9)
- Did: the work of the entries above as one commit, moved from c89cc9bb7 (old head b311d8831) onto the branch of O5, and one commit with its recordings. Conflicts: `spec/README.md` (this row is 1.436 now) and this file (both notes kept). No source file had one.
- What differs from b311d8831: the two recordings of the end-to-end test, made over T-P6-305; the change rows of EL-COMP-009 and `spec/README.md`, which spoke of the tag only and now of every constant a record leaves out. The rule: **a value is of a record, or of a union that has it, only if it has every constant the record leaves out**, wherever it is read, decoded, drawn or made from a counterexample.
- Evidence, on this tree:
  - the 72 test files of `tsir`, `drt`, `smt` and `cli` that read the codec, the generator or the gate, with `drt-{tag-of-an-encoded-variant,literal-tag-unions,variant-shape-collision}` and two tests of O5 → exit 0, 74 files, 2424 passed.
  - `node scripts/compare-outputs.mjs --base f70bab1e9` → `0 of 622 programs changed (outcome 0, TSIR 0, Lean 0); 1 new, 0 gone; 1 with an error thrown on both sides`.
  - `node scripts/run-check.mjs --step 80-drt-pr` → passed, 27604 cases, the pin unchanged. `node scripts/record-tsir.mjs --check` → exit 0, 411 recordings. `npx tsc -p packages/tsconfig.json` → exit 0. The three spec checks → OK, 426 CCRs.
- Mutants, by hand, on this tree: 23, all killed by 7 unit files (122 tests, green without a mutant): seven of the comparison and `tagsLeftOut` (none, all, the first only, by text, a missing one passes, an unknown table, the tag that told the variant asked twice), two of the encoder (at the record, at the union), four of the decoder, four of the drawing, two of the declared fields, four of the counterexample.
- **With T-P6-277** (tried on tsl/O5-on-277 at 19fdf0d4a, in a scratch worktree): `buildRecordAt` read as a whole. Its loop draws an optional field absent, present, or present as `undefined` where `admitsUndefined`; the last line adds the constants to whatever was drawn. Both hold. The test for it is written (a variant with an optional field that admits `undefined` and one that does not, at the record and at the union, each value with its tag and encodable) and passes there with 9 other files, 175 tests. It needs `admitsUndefined`, so it enters this branch with the rebase over T-P6-277. Conflicts there: only `fixtures/README.md`, `spec/README.md` and `spec/components/009-drt-encoding.md`.
- Regenerated artifacts: the two recordings and the request list of the end-to-end test. Touches amended on `main` (d5545bc6f); `vitest.config.ts` gains a line of `SPAWNING_TESTS` only.
- Flakes: none. Deferred: `pnpm check` (§9.2).
- Next: one review with the slice of O5. After T-P6-277: rebase, add the test, record again.

### 2026-12-27T14:40Z · obj-O1 · in-progress → review (on top of tsl/O5-one-type-of-a-union at ae2b63862, tsir/0.20)
- Did: rebased onto the final form of O5, no conflict. A record now says its own constants, and `variantTags` gives them with the tags of its unions; `tagsLeftOut` reads that alone, so no place that reads, makes or draws a record changed. New rows hold a record that says a constant itself, in no union: compared, given back, drawn, allowed as a field, and made in a counterexample. One commit has the recordings of the end-to-end test.
- **What rests on this harness, and what it shows.** The counts of `.reports/tsl/drt/pr.json` do not change (27604 cases), so no agreement of the corpus rested on the missing comparison. The DRT mutation report was not run: one run is due for this task, T-P6-262 and T-P6-322 together.
- Evidence, on this tree:
  - `npx tsc -p packages/tsconfig.json` → exit 0. `node scripts/record-tsir.mjs --check` → 415 recordings are what the front end gives, before the 2 of this test were added.
  - the test files of `packages/tsir`, 11 of `packages/drt`, `packages/smt/test/reify.test.ts` and 5 of `packages/cli`, the end-to-end test over real Lean among them → exit 0, 2628 passed.
  - `node scripts/run-check.mjs --step 80-drt-pr` → the step passed (exit 3 is a partial run), the tree clean after it.
  - `node scripts/compare-outputs.mjs --base ae2b63862` → `0 of 629 programs changed (outcome 0, TSIR 0, Lean 0); 1 new, 0 gone`.
- Mutants, by hand, of the reading of a record's own constants: 7, all killed; the 23 of the entry of 11:02Z were of the same code and were not run again.
- Flakes: none. Deferred: `pnpm check` (§9.2).
- Next: one review with the slice of O5; then T-P6-262.

### 2026-12-27T15:25Z · obj-O1 · review, on top of tsl/O5-one-type-of-a-union at b3687389a (B3, B4 and N2 repaired)
- `tagsLeftOut` is on the branch of O5 now and gone from this one; `withTags`, `checkLeftOut` and `tagsBeside` stay here. EL-COMP-009 has revision 1.39. No other change of code.
- **Every reader of the fields of a record in the packages of this task, judged** (lines of this tree). B3 and B4 were two false theorems from readers that looked at the fields and meant the properties.
  - Means the properties, and takes the constants: `drt/src/arbitrary.ts` `taggedRecord` (429), which both makers of a record go through, `smallestDecl` and `buildRecordAt`; `drt/src/compare.ts` `recordParts` (617, the own keys a value may have); `smt/src/reify.ts` `recordValue` (130), which `defaultOf` and `decodeModelValue` go through; `tsir/src/value.ts` at the record and at the union, for encoding (`checkLeftOut`) and decoding (`withTags`).
  - Means the fields, since it reads an encoding, which holds no constant: `compare.ts` `cmp` (336 to 340: the constants of the Node value were compared when it was encoded); `value.ts` `encodeRecordAt` (833), `checkRecord` (959 to 965), `decodeRecord` (1118, its caller adds the constants).
  - Means the fields, since it reads a value of the solver, whose datatype has the fields only: `reify.ts` `recordItems` (144, 157) and `inputClass` (779). A constant takes one value, so it neither tells two models apart nor needs a term.
  - Asks which types a field leads to, and a constant leads to none: `arbitrary.ts` `declGraph` (195) and `finiteRanks` (266: a constant is one finite value, it raises no rank); `value.ts` `scanDecl` (645) and `recordForm` (747, the parts of the codec that the translator writes).
  - `arbitrary.ts` `recordFieldsOf` (438) and `slotsOf` (782, 783): a constant is no place that a tie may write or read; the tie of the whole record copies it with the record.
  - `encodeUntyped` and `decodeUntypedValue` have no type: they take the own keys that are there. `packages/cli/src` and `scripts` read no fields of a record.
- Evidence, on this tree:
  - `node scripts/record-tsir.mjs --all` → nothing to write; the 2 recordings of this test are as they were. `npx tsc -p packages/tsconfig.json` → exit 0.
  - the files of the entry of 14:40Z → exit 0, 2629 passed. `node scripts/run-check.mjs --step 80-drt-pr` → passed (exit 3 is a partial run), 27604 cases, the pin of the branch of O5 as it is.
  - `node scripts/compare-outputs.mjs --base b3687389a` → `0 of 629 programs changed (outcome 0, TSIR 0, Lean 0); 1 new, 0 gone`.
- Not done: the full run of the DRT mutation report. It comes once, on this tree, after T-P6-402 is on `main` and both branches stand on it.
- Next: wait for that; then the review with O5.

### 2026-12-27T17:30Z · obj-O1 · the complete run of the mutation report, and what follows from it → review
- `node scripts/drt-mutation.mjs --jobs 4` at fcc25970b → exit 0. 600 mutants: 416 killed (4 of them by the nightly pass), 0 survived, 6 equivalent, 171 uncompared, 5 outside only, 2 unreachable, 0 errors. Each of the 600 has the verdict it had in the committed report; there is no new survivor.
- The four of the nightly pass, killed: `entryCount:drop-right-and:0`, `scoreOf:const+1:0`, `scoreOf:const-1:0`, `isBoundedValue:drop-left-and:0`.
- The report has the key of each result now (T-P6-402, D-35). `--check-fresh`, and with `--scope program`, on this tree → `fresh (600 mutants, each with its key)`, no result older than a shared input.
- D-35 K6 is done: `checkFresh` reads only a report whose results have their keys, and EL-COMP-009 §8.7 says what a result holds for.
- This branch, `tsl/O1-352-report`, is the train's order of the commits (9e27facb8) and this one on it. No test reads another input than before.
- Evidence: `node scripts/run-check.mjs --step 86-drt-mutation-fresh` → passed. `npx vitest run tests/drt-mutation-fresh.test.ts tests/drt-mutation-post-state.test.ts` → exit 0, 68 passed.
- Found on the way, not changed: the comment at `scripts/check-plan.mjs` line 54 still says that step 86 compares only the digest of the corpus.
- Next: merge with the train; then the keys of T-P6-402 (689dc8127).

### 2026-12-27T17:28Z · obj-O5-rev-1 · review → done (approved)
- Judged at 989ce3f7a (11 of 11 mutants killed; wrong and missing constants diverge, right models agree), then 1d3647b71 and 0ad4a0e1a (K6): the old format of the report is refused, two mutants of mine killed. The mutation report of ee4e7cf5f: 600 mutants, no other verdict than before, fresh in both scopes.
- It lands with the slice of T-P6-279; the gate and its results are in the entry there.
- `pnpm check` → deferred to the sentinel (§9.2)
