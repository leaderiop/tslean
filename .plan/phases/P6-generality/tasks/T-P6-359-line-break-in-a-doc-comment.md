---
id: T-P6-359
title: "A line break in the tag of a union moves the source map of every declaration below it: the doc comment of the record holds the break as it is"
phase: P6
lane: translate
status: done
owner: obj-O9
claimed_at: 2026-12-29T03:12Z
size: S
priority: normal
depends_on: [T-P6-340]
human_gate: null
touches:
  - "packages/translate/src/print.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/test/mutation-emit-oracle.test.ts"
  - "packages/translate/test/line-break-in-a-doc-comment.test.ts"
  - "packages/translate/test/mutation-emit-print.test.ts"
  - "packages/translate/test/fixtures/line-break-in-a-doc-comment/**"
  - "fixtures/README.md"
  - "packages/translate/test/recorded/2dd4ce8d06b7cbf92451baa9301e8b0a7055299d23540a00c35e4d12b178c8a9.json.gz"
  - "packages/translate/test/recorded/requests/translate/line-break-in-a-doc-comment.json"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-359 — a line break in a doc comment

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf196-rev-T-P6-340: `name-capture.test.ts` went red on the fixture of T-P6-340. The defect was there before it. The values are right; the lines are not.

## Goal
Each emitted declaration starts at the `leanLine` its outcome and its source map say, whatever text a name, a tag or a member of the source holds.

## Why
```ts
type Odd = { readonly tag: "a\nb"; readonly v: number }
type Odds = Odd | { readonly tag: "b"; readonly v: number }
export const tagOf = (o: Odds): string => o.tag
```
The record of the variant is named by its tag, and `type-decls.ts` writes that name in a doc comment through `docCommentText` (`packages/translate/src/print.ts`), which keeps a line break as it is. The comment is one entry of the list of lines and two lines of the file, so the `leanLine` of every declaration below it is one too small. `lineCommentText` escapes the break (T-P2-50). `packages/cli/src/pipeline/locate.ts` finds the declaration of a Lean diagnostic by these lines.

## Read first
- `packages/translate/src/print.ts`: `docCommentText`, `lineCommentText`
- `packages/translate/src/translation.ts`: where `leanLine` is computed
- every caller of `docCommentText`: `type-decls.ts`, `unions.ts`, `typeof-unions.ts`, `externals.ts`, `oracle.ts`

## Instructions
1. Red first: a tag, a tag field, a member of a union of string literals and a field name of an unnamed record, each with `\n`, `\r` and `\r\n`: the line at `leanLine` declares the declaration.
2. The two functions share one escape of lone surrogates and line breaks.
3. Look for any other entry of the lists of lines that can hold a break, and say in the handoff what was found.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/line-break-in-a-doc-comment.test.ts` → exit 0, red before the change
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T12:18Z · obj-O9 · in-progress → review
- Head: 101e56e29 on `tsl/T-P6-359`, from 948b7e433.
- Did: `docCommentText` and `lineCommentText` in `print.ts` now share one function, `oneLine`: a lone surrogate and a line break are written as escapes. Before, only the line comment did that for a break.
- Red first: on `print.ts` of 948b7e433 both rows of the new test are red. Three enums and all six values stood on another line than their `leanLine`, and the source map named 13 declarations that their line does not declare.
- The fixture: a tag, a member of a union of string literals and a field name of an unnamed record, each with `\n`, `\r` and `\r\n`; a tag field, and a field of a record beside a string, with `\n`. The field names themselves reach no comment today: the name of an unnamed record is made without them. The tag field is shown above the shared shape, in a file of its own, so the second row reads every file of the translation.
- **Instruction 3, other entries that can hold a break: none found**, by reading each place in `packages/translate/src` that writes a comment. Names, tags, members and reasons go through one of the two functions; the others hold fixed text or the id of an assumption. Names in code are quoted with `⟪000A⟫`, strings in code with `\n`.
- Acceptance at the head: the new test and `mutation-emit-print` 66 of 66; `gen-corpus-lean --check` exits 0 (161 files identical); `tsc`, `source-readers`, `source-rows`, `static-steps`, `guards`, `projects`, `gate-readers` and `affected-tests` exit 0; `compare-outputs --package translate` 0 of 729 programs changed, 1 new. The emitted file of the fixture was not compiled by Lean. No full check was run (§9.2).
- Probes: 8 mistakes by hand in `print.ts` (each break left raw, `\r` written as `\n`, each function without `oneLine`, a surrogate pair split, each delimiter left), 8 found.
- Deviations: a row of `mutation-emit-print.test.ts` expected the raw break in a doc comment. It is replaced by one that expects the escapes. The two recordings of the new test are added to `touches`.
- Regenerated artifacts: none. Recorded: `packages/translate/test/recorded/2dd4ce8d…json.gz` and the list of the new test.
- Flakes: none.
- Next: a reviewer.

### 2026-12-29T12:35Z · obj-O9 · review → review
- Did: the review of a23725fad9c9aea9e on 101e56e29. New head 44ecc10ec.
- The answer to instruction 3 above was wrong. One place did write user text into a comment as it is: the head of each module's oracle file (`oracle.ts`, `/-! DRT oracle for ...`). A folder whose name ends in "-" ended the comment, the oracle did not build, and `analyze` said that Lean was not compared. The path now goes through `docCommentText`. My search had looked for `/--` and `--` only. This one covers every `/-` and `--` with an inserted text in `packages/*/src` and `scripts`: the rest is fixed text, an id of an assumption, a text already escaped, or `externals.ts:74`, which escapes every character outside a short list.
- A row in `mutation-emit-oracle.test.ts` with the paths `odd-/inner.ts` and `odd/-inner.ts`; red without the change. A path with a line break has no oracle file, so there is no case for it.
- Acceptance at the head: `mutation-emit-oracle` 23 of 23; `gen-corpus-lean --check` 161 files identical; `tsc`, `source-readers`, `source-rows`, `static-steps`, `guards`, `projects`, `gate-readers`, `touches`, `affected-tests` exit 0. `compare-outputs` was not run again.
- `touches` has `oracle.ts` and that test now. T-P6-610 (obj-O6) also names `oracle.ts`.

### 2026-12-29T12:36Z · a091-successor · review → done (44ecc10ec)
- **Did:** attacked the shared function with 41 texts, each as a string member, a tag, a tag field, a field name and a field beside a string: LF, CR, CR LF, U+2028, U+2029, U+0085, form feed, vertical tab, tab, NUL, BOM and U+202E, each with and without a backslash before it and with an `axiom` behind it; `-/` and `/-` alone, nested, split by a break or a lone surrogate, and in parts that could join. On 101e56e29 Lean built all of it and the new fixture's file: 6,766 constants of the project, no axiom; the 650 entries of the source maps each stand on a declaration.
- **Found:** the raw path at the head of an oracle file (`src/odd-/inner.ts`): `analyze` said "LEAN WAS NOT COMPARED". On 44ecc10ec the same program is compared and agrees.
- **Commands** on 44ecc10ec: line-break-in-a-doc-comment, mutation-emit-print, mutation-emit-oracle and oracle, 96 of 96; `gen-corpus-lean --check`, 161 files identical.
- **Not run:** the author's mistakes, compare-outputs, the gate (the merge runs it), `pnpm check` (sentinel, §9.2).
- **Valid for:** this head, and a move of it where range-diff shows only "=".
