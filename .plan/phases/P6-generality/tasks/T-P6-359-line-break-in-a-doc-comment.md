---
id: T-P6-359
title: "A line break in the tag of a union moves the source map of every declaration below it: the doc comment of the record holds the break as it is"
phase: P6
lane: translate
status: in-progress
owner: obj-O9
claimed_at: 2026-12-29T03:12Z
size: S
priority: normal
depends_on: [T-P6-340]
human_gate: null
touches:
  - "packages/translate/src/print.ts"
  - "packages/translate/test/line-break-in-a-doc-comment.test.ts"
  - "packages/translate/test/mutation-emit-print.test.ts"
  - "packages/translate/test/fixtures/line-break-in-a-doc-comment/**"
  - "fixtures/README.md"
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
- [ ] `npx vitest run packages/translate/test/line-break-in-a-doc-comment.test.ts` → exit 0, red before the change
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
