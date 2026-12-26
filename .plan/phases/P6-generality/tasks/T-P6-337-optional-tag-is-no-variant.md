---
id: T-P6-337
title: "A record whose tag is optional (`{ _tag?: \"A\"; v: number }` written in place, or a spread of one) is taken for the variant `A` of a union: its tag is always `\"A\"` in Lean, a silent wrong value"
phase: P6
lane: front
status: done
owner: wf196-impl-T-P6-337
claimed_at: 2026-12-26T17:29Z
size: S
priority: critical-path
depends_on: [T-P6-243]
human_gate: null
touches:
  - "packages/front/src/types/structural.ts"
  - "packages/front/test/optional-tag-is-no-variant.test.ts"
  - "packages/front/test/fixtures/optional-tag-is-no-variant/**"
  - "packages/translate/test/text-cast-to-a-tag.test.ts"
  - "packages/translate/test/fixtures/text-cast-to-a-tag/optional-tag.ts"
  - "fixtures/README.md"
  - "packages/translate/src/convert.ts"
  - "packages/translate/test/mutation-convert.test.ts"
  - "packages/translate/test/optional-tag-is-no-variant.test.ts"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
  - "packages/front/src/ownership/exact.ts"
  - "spec/components/007-ownership-tier1.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-423
---

# T-P6-337 — a record with an optional tag is no variant

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf189-impl-T-P6-243, from its probes. **Silent: Lean's value is not Node's, with no cast, predicate or assertion.**

## Goal
A record type is the variant record of a union only if its tag field is required, as the variant's is.

## Why
```ts
type U = { readonly _tag: "A"; readonly v: number } | { readonly _tag: "B"; readonly v: number }
interface O { _tag?: "A"; v: number }
export function fromInput(x: { readonly _tag?: "A"; readonly v: number }): string { return x._tag ?? "none" }
export function copied(t: string): string { const q: O = { v: 1 }; const a: O = { ...q, v: t.length }; return a._tag ?? "none" }
const inlineArg = (x: { readonly _tag?: "A"; readonly v: number }): string => x._tag ?? "none"
export function inlineParam(t: string): string { return inlineArg({ v: t.length }) }   // refused TSL-E500, Node "none"
```
`claimantOf` (`packages/front/src/types/structural.ts`) compares the optionality of every field but the tag: `tagged.optional` is not asked. The parameter of `fromInput` and the spread in `copied` are therefore the record `UA`, which holds no tag. On `main` `copied` gives `"A"` in real Lean where Node gives `"none"`. Since T-P6-243 the spread checks the tag of what it copies, so `copied` is a model failure; the parameter of `fromInput` is still the variant (read in the TSIR and the emission, not run).

Measured: with `tagged.optional ||` added to that test, every function above but `fromInput` (not run) gives Node's value in real Lean, and `inlineParam` is emitted.

## Read first
- `packages/front/src/types/structural.ts`: `claimantOf`, `variantRecordOf`, `unsettledRecords`
- `packages/translate/test/fixtures/text-cast-to-a-tag/optional-tag.ts` and its test, which accepts a model failure until this task

## Instructions
1. Red first: the functions above, a boolean tag, a tag that is `"A" | undefined` and required, a generic instance, in Node and in real Lean.
2. Ask for a required tag in `claimantOf`. Look for the same omission wherever else a record is matched with a variant (front and `convert.ts#tagOfRecord`).
3. Make the row of T-P6-243 (`copied`) ask for Node's value alone.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/optional-tag-is-no-variant.test.ts packages/translate/test/text-cast-to-a-tag.test.ts` → exit 0, the new rows red before the fix
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The check of a tag where a record is made (T-P6-243).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T19:10Z · wf196-impl-T-P6-337 · claimed → in-progress → review
- Did:
  - `structural.ts#claimantOf` asks for a required tag. A record `{ _tag?: "A"; v }` keeps its tag as a field, wherever it is written and whatever is declared first.
  - `convert.ts#rebuildRecord`: a variant's record holds no tag, and a slot for it that was not exactly a text, a boolean, the literal or an enum was given `none`. That was a silent wrong value on `main` too (`_tag: "A" | undefined`, `string | undefined`, `"A" | null`, `_tag?: "A" | "Z"`, `boolean | undefined`), and the first change alone would have sent more programs there. The tag is now converted to the slot as any literal is, and a slot that cannot hold it has no conversion (`TSL-E512`).
  - `tagOfRecord` (front `exact.ts` and `convert.ts`): the tag of a record is one every value has in that very field. An optional one is none, and the tag of a union told apart by another field is none. A cast of a union to a record with an optional tag still names the arm (`claimedTag`), since the value has a tag.
  - `exact.ts#widenRecord`: the tag of a variant is not a missing field. Without it a list, a field or a function of variants would be refused `TSL-E305` at an inline `{ _tag?: "A"; v }`, where it was right before.
  - Looked at and left: `expr.ts#heldTag` and `map-type.ts#discriminantOf` ask for a required tag already. `model-run.ts#tagHeld` does not, and must not: it judges the cast of a union to such a record, as `claimedTag`. `adapters/effect.ts#embedsError` does not ask; a cast of a computation that fails with such a record to one that fails with the union is refused by the translator (`TSL-E512`, three forms run by hand), so nothing wrong comes out and no test could tell the change.
- Acceptance:
  - `npx vitest run packages/front/test/optional-tag-is-no-variant.test.ts packages/translate/test/optional-tag-is-no-variant.test.ts packages/translate/test/text-cast-to-a-tag.test.ts tests/vitest-projects.test.ts` → exit 0, 29 passed. With the three `src` files of `main`, the first three files: 8 failed. 31 functions at 2 arguments and 2 constants, Node against `#guard` in real Lean; wrong answers are rejected.
  - 202 test files (conversions, exactness, variants, unions, tags, records, `mutation-expr-s*`, unsound programs, guards, `scale-bound`, `pipeline`) → 4401 passed, 1 failed: `tests/vitest-projects.test.ts` (d), the new Lean test was not in `SPAWNING_TESTS`. Added; the file passes (line above). No source changed after this run.
  - `npx vitest run packages/cli/test/verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0
  - `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `drt-mutation --check-fresh` → exit 0, no file changed
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-337`, `check-registries`, `check-links`, `check-ccr` → exit 0
  - `run-check.mjs --step` with the 17 static steps of §9.2 rule 3 and 71 (both), 72, 73 → all passed; with 53, 88, 89-unsound-programs, 90 → all passed
  - `pnpm check`: not run, deferred to the sentinel (§9.2)
- Tree: 3e023f831bfc680dcd619257f687ac0cc8c98acd before this entry; base commit `857b40967`
- Baseline-only: no
- Probes: 18 hand mutants of the changed rules, 14 killed (each guard removed or inverted; `.optional` in `claimantOf` → the front rows of the records; `none` for a slot that cannot hold the tag → `mutation-convert`; the exactness guard → `variantList`, `variantFunction`). 4 survive and are equivalent: two let a record that has the tag field without a literal fall through to its variant, and no variant record holds its own tag field; two drop the test for a number literal, and no variant has a number for a tag.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: none under `.reports/`
- Deviations:
  1. Touches amended on `main`: `convert.ts` with its tests, `exact.ts` (after T-P6-297 merged), EL-COMP-018 1.16, EL-COMP-007 1.48, CCR-EL-423.
  2. `mutation-convert.test.ts`: the row where a record with `_tag: 1` took the tag of another union pinned the old fall through. It asks for the refusal now.
- Programs lost: none found. Casts of a record with an optional tag to the union were refused before (`TSL-E500`) and still are (`TSL-E512`).
- Open: none.
- Next: T-P6-316 can drop this edge once merged.

### 2026-12-26T20:36Z · wf196-rev-T-P6-337 · review → done
- Verdict: approved. Merged under PROTOCOL §9.2 (no full check before the merge; `pnpm check` is deferred to the sentinel).
- Diff: inside the touches on `main`, no tracker edit. All three deviations accepted. The amended touches are the same defect (a variant's tag lost or invented where records meet). The changed row of `mutation-convert` pinned a wrong rule. `embedsError` was tried again: a cast of an Effect whose error has an optional tag is refused before Lean (`TSL-E217`, `TSL-E305`), so no wrong value comes out.
- Probes: 47 throwaway functions beside the fixture (`Partial`, mapped types, intersections, generics, tuples, lists, nested records, destructuring, two tags, casts both ways, a tag assigned later), Node against real Lean, with the `src` of the branch and of `main`. No wrong value; no program that `main` translated right is lost. A cast of a record that has no tag to the variant is a model failure, as before.
- Mutations: 16 of my own on `structural.ts`, `exact.ts` and `convert.ts`, 14 killed at first. `admitsTag` without following an alias survived: row added (`OnlyA`, `OnlyB` in `mutation-convert.test.ts`), which kills it. A number literal taken for a tag survives and is equivalent: no variant has a number for a tag.
- Added by the reviewer: that row.
- Rebases: `spec/README.md` revision 1.426 (1.425 went to T-P6-326), rows of `fixtures/README.md` kept from both sides.
- Pre-merge gate:
  - on the tree rebased on `72722d424`: `heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 11503 passed (record a5bad1822c57037c); the same for `packages/translate` → exit 0, 4615 passed (record a6768bf129799ed4). The front suite ran whole.
  - `main` then took T-P6-326 and T-P6-376. On the tree rebased on `a5fd40f69` I ran again what they can affect: the tests T-P6-326 changed, this task's tests and `mutation-convert`, the guards, the nine pinned files of the wave, `verify.test.ts` (report digest), `scale-bound`, `pipeline`, `census-generality-fresh` → exit 0. The suites were not run again. After that only plan commits came.
  - on that same tree: typecheck, hygiene, `check-plan`, `--touches-diff`, registries, links, ccr, `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` (`--check`), `drt-mutation --check-fresh` → exit 0; the 17 static steps → exit 3 (their pass); steps 71 (both), 72, 73, 75, 89-unsound-programs → exit 0.
- R4: no regenerated artifact changed.
- Baseline-only: yes (no failure on the final tree)
- Flakes: none
- Correction (2026-12-26, wf196-rev-T-P6-337): the probes were 45 functions, not 47. 25 of them were emitted and compared with Node in real Lean on the branch; the other 20 are refused, on the branch as on `main`. 7 more, with an Effect, are the ones behind the line on `embedsError`.
