---
id: T-P6-338
title: "A record made with a union of literals as its tag (`{ _tag: k, v: 1 }` with `k: \"A\" | \"B\"`) is refused TSL-E512 at the union it is a value of"
phase: P6
lane: translate
status: done
owner: obj-O5
claimed_at: 2026-12-31T20:27Z
size: M
priority: normal
depends_on: [T-P6-243, T-P6-360]
human_gate: null
touches:
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/unions.ts"
  - "packages/translate/src/expr/type-relations.ts"
  - "packages/translate/src/expr/landing.ts"
  - "packages/translate/test/tag-of-a-union-of-literals.test.ts"
  - "packages/translate/test/fixtures/tag-of-a-union-of-literals/**"
  - "packages/translate/test/text-cast-to-a-tag.test.ts"
  - "packages/translate/test/fixtures/text-cast-to-a-tag/refused.ts"
  - "packages/translate/test/fixtures/text-cast-to-a-tag/tsconfig.json"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "vitest.config.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-796.md"
  - "packages/translate/test/every-test-is-a-boolean.test.ts"
  - "packages/translate/test/field-added-by-predicate.test.ts"
  - "packages/translate/test/contradicting-constants.test.ts"
  - "packages/translate/test/refused-owner.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-796                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-338 — a tag that is one of several literals

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf189-impl-T-P6-243, from its probes. Loud: a refusal, no wrong value.

## Goal
A record whose tag is typed as a union of literals is emitted at the tagged union TypeScript lets it be a value of: the constructor is chosen by the value of the tag.

## Why
```ts
type U = { readonly _tag: "A"; readonly v: number } | { readonly _tag: "B"; readonly v: number }
export function castUnion(k: "A" | "B"): string { const u: U = { _tag: k, v: 1 }; return u._tag }
```
Refused on `main`: `TSL-E512`, "`Record_tagV-…` → `U` has no conversion".

## Read first
- `packages/translate/src/convert.ts`: `tagOfRecord` and the conversion of a record into a union
- `packages/translate/src/expr.ts`: `givenTags`, `recordTags` (T-P6-243: the tag is checked by its value, whatever its type says)

## Instructions
1. Red first: the function above, a boolean tag (`ok: b` with `b: boolean`), variants with other fields of one name, a tag that is a cast and is neither literal, in Node and in real Lean.
2. Branch on the value of the tag, one constructor for each literal; any other value is a model failure. The reference run judges by the same rule.
3. A record with more than one such tag, or whose fields fit only some variants, stays refused.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/tag-of-a-union-of-literals.test.ts packages/translate/test/text-cast-to-a-tag.test.ts` → exit 0, red before the change
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A union whose member has several tags itself (`{ k: "A" | "B" } | { k: "C" }`), refused TSL-E103 by the front.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/tags.ts`, `expr/type-relations.ts`, `expr/object.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-31T20:27Z · obj-O5 · claimed
- The conversion is in `convert.ts`; `expr/tags.ts` and `expr/object.ts` need no change. `expr/landing.ts` tells the reference run, and `expr/type-relations.ts` that such a tag is no claim.
- A text may be neither tag, so it is bound as a value that can fail. That has a place where the value lands itself or in an option, and none inside a list or a record: there a text stays refused, and a boolean tag is converted.

### 2026-12-31T21:11Z · obj-O5 · handoff
- **Rule.** A record whose tag is typed as several literals (`{ _tag: k }` with `k: "A" | "B"`, `{ ok: b }`) becomes the variant that the value of the tag names. A boolean tag is an `if` with two arms. A text may be none of the literals where a cast or a predicate claims it, so it is bound, and a false one is a model failure.
- **Limits.** A text tag inside a list or a record stays refused (TSL-E512): a term there has no place for the failure. So does a record that would fill a field with `none`, a tag that may be absent, a second constant that the record does not say, and a literal that is the tag of no variant.
- **Module constants.** The reference run judges the tag by the same rule: a false one is TSL-E502, and Lean rejects the same constants without it.
- **Rows.** 20 functions, equal to Node in Lean at each tag; 6 refused; 4 false constants.
- **Moved.** The row of `text-cast-to-a-tag` that was refused is accepted now. Spec 008 has the new text of TSL-E512 (CCR-EL-796).
- **Mutants by hand.** 13 of 13 red. The reviewer found that two of them, which I had called without effect, need rows; they are `castVariant`, `claimedOfThree` and `claimedWithConstant`.
- **Checks on 8e7015c53, the last source change; all green but one.** Types, test types, front hygiene, spec changes, goldens, corpus, gate readers, recordings, the related tests (388), the generality, translate and qadi censuses, the Lean scenarios, the panic files (431), touches. The guards were red on 1 of 556: a row of the new test accepted any failure. Repaired in 1cdff43ba.
- **Checks on 9b3a9b0d9 (tests and provenance only after 8e7015c53).** Guards and both tag tests 552 of 552, test types, and the recordings: 597 are what the front end gives.
- **After 9b3a9b0d9.** One file but this one: 2f85bb235 renames the provenance file of `text-cast-to-a-tag` to the name its row has now, for which `spec-changes` was red. It is green since.
- **Not run.** `pnpm check`.

### 2026-12-31T21:12Z · obj-O6 · review → done (head 8251a10f5)
- **Verdict:** approved. I read the source, the spec, the rows and this log. No source line changed for the review.
- **A probe of my own**, about 110 small functions; those that are emitted ran in Node and in real Lean with the texts "A", "B" and "Q" and a boolean. No wrong value. A false tag by a cast, a lying predicate, a list or an optional field read with `!`, in a parameter, a `push`, a `Map`, a `try` or a spread is a model failure, and TSL-E502 in a module constant, also nested and in a list. Fields of one variant alone, optional and nested ones, `-0` and `NaN` in a field, and a spread after the tag have Node's value. Numeric tags and unions with two tag fields are refused by the front end.
- **Found:** two mutants that the author had called without effect. With `.some(() => false)` in `claimsRecordTag` a false cast to one variant gives a wrong value; with `some` in place of `every` in `tagsOfRecord` a claimed variant of three tags is refused. Both have a row now (9b3a9b0d9).
- **Run by me, exit 0:** both tag tests, `tag-of-a-claimed-variant` and `import-layers-translate`, 32 of 32, on 8e7015c53; both tag tests, 14 of 14, on 9b3a9b0d9.
- **From the author, not run by me:** the 13 mutants on the last rows, the censuses, the corpus, the Lean scenarios, the panic files, the recordings and the guards. **Run by nobody yet:** the gate (the landing) and `pnpm check` (the sentinel).

### 2026-12-31T21:24Z · obj-O5 · touches: two tests that were red after the review
- `every-test-is-a-boolean` names the files that say of a term that it decides; `convert.ts` is one now, with its reason.
- `field-added-by-predicate`: the row `booleanTag` expected a model failure for a false claim about a boolean tag. The value of the tag decides now, and the answer is Node's.

### 2026-12-31T21:33Z · obj-O5 · touches: two more rows that were refused
- `contradicting-constants`, row `apartE`: a true claim about a record whose tag decides has Node's value now.
- `refused-owner`, row `build`: a literal tagged by a union value is what this task serves; it is emitted.

### 2026-12-31T22:27Z · obj-O5 · handoff after two reds
- **Reds after the review, all mine.** My related tests were chosen by file name, so four test files were not among them. The whole suite of `packages/translate` ran this time.
- **Three older rows whose answer changed, for the reviewer to judge:**

  | Row | Old answer | New answer in Lean | Node |
  | --- | --- | --- | --- |
  | `field-added-by-predicate`, `booleanTag({ ok: false, v: 1 })`: a predicate claims `ok: true` falsely, and the value goes to a function of the union | model failure | `false` | `false` |
  | `contradicting-constants`, `apartE()`: a record with `type: "add" \| "del"` is cast to the union of both, which is true | refused, TSL-E512 | `"del"` | `"del"` |
  | `refused-owner`, `build(b, n)`: `{ kind: t, x: n }` with `t: "a" \| "b"` | refused, TSL-E512 | emitted; this test does not run it | `n` or `-n` |

  The first two are compared with Node in Lean by their own tests. `build` has the form of `declared` in `fixtures/tag-of-a-union-of-literals`, which `tag-of-a-union-of-literals.test.ts` compares with Node in Lean at both tags.
- **The rule about an `if`** (`every-test-is-a-boolean`, found by landing place 2). `convert.ts` wrote its `if` as text. The tests are terms that decide now, printed by `print.ts`, and the file is in the list of that test with its reason. The Lean text has one more pair of parentheses around each such `if`.
- **Last source change: d95c6c15b.** c4897ded8 after it changes two test files only.
- **Whole suites.** `packages/translate` on d95c6c15b: 5778 of 5780; the two red ones are the rows `apartE` and `build` of the table, and both files are green on c4897ded8 (9 of 9). `packages/cli`, `packages/drt` and `packages/tsir` on c4897ded8: 236 files, 6861 tests passed, 1 skipped.
- **Other checks on d95c6c15b.** Goldens, corpus, spec changes, Lean scenarios, type checks, front hygiene, translate imports; guards and source readers 665 of 666: `test-tree-purity` compares the tree before and after a call, and I was editing two test files in it at that time, which is the likely cause. Alone it is green, 37 of 37.
- **Not repeated on the new source.** The three censuses, the recordings check and the panic files; they were green on 8e7015c53, and the repair changes no rule, only a pair of parentheses in the Lean text.
- **Mutants by hand,** again on the rewritten code: 13 of 13 red.

### 2026-12-31T22:29Z · obj-O6 · review → done (head 409917ff2)
- **Verdict:** approved again. The diff since my first `done` (f7c114fae) is `convert.ts`, four test files and this file. In `convert.ts` the same tests in the same order are printed by `print.ts` now; no rule changed.
- **The three rows:** right. `booleanTag` and `apartE` have Node's value, compared in Lean by their own tests. `build` is emitted, and the values of its form are compared with Node in `tag-of-a-union-of-literals`.
- **Run by me on 409917ff2:** my probe again (Node and real Lean, the same values or a model failure, no wrong value), and the five test files of this change and of both reds, 21 of 21.
- **Missed by me the first time:** the two files that were red then. I had not run the whole suite, nor asked for it.
- **From the author, not run by me:** the whole suites, the 13 mutants. **Not repeated by anybody on this source:** the censuses, the recordings check and the panic files. **Run by nobody yet:** the gate and `pnpm check`.
