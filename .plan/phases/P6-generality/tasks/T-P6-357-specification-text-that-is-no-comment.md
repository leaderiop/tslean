---
id: T-P6-357
title: "Text that starts a line with `//@` inside a template literal or a block comment is read as a specification: TSL-E260 or TSL-E261"
phase: P6
lane: front
status: review
owner: obj-O9
claimed_at: 2026-12-29T13:36Z
size: S
priority: normal
depends_on: [T-P6-326]
human_gate: null
touches:
  - "packages/front/src/specs.ts"
  - "packages/front/src/trust.ts"
  - "packages/front/src/comments.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/specification-text.test.ts"
  - "packages/front/test/comments-and-checker-panic.test.ts"
  - "packages/front/test/mutation-specs-effects-specs.test.ts"
  - "packages/front/test/fixtures/specification-text/**"
  - "fixtures/README.md"
  - ".plan/mutation-scope.json"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-357 — a specification is a comment, not a text

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf196-impl-T-P6-326, from its probes. Loud, never a wrong value.

## Goal
Only a `//` comment is read as a specification, or counted as a use of `@ts-ignore`.

## Why
````ts
export const doc = `
//@ requires x > 0
export function f() {}
`                                      // TSL-E261
/*
//@ ensures __result > 0
*/                                     // TSL-E261
````
`scanSpecAnnotations` splits the text of the file into lines, and does not know what a line is part of. `scanTsIgnoreComments` does the same: a text that mentions `@ts-ignore` is an assumption of the report.

## Read first
- `packages/front/src/specs.ts`: `scanSpecAnnotations`, `isSpecLine`
- `packages/front/src/trust.ts`: `scanTsIgnoreComments`

## Instructions
1. Red first: both forms, a text in an expression of a template, a regular expression and a JSX text that hold `//`, a comment inside `${…}` (a comment: read).
2. One list of the comments of a file, read from its syntax tree, for both scans. `trust.ts` counts a block comment too, as the checker does for `/* @ts-ignore */`: confirm against the checker which forms suppress an error.
3. No comment that is a specification or a suppression today is lost.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/specification-text.test.ts` → exit 0, red before the fix
- [x] `npx vitest run packages/front/test/specs-wiring.test.ts packages/front/test/comments-and-checker-panic.test.ts packages/front/test/assumption-lint.test.ts` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T15:09Z · obj-O9 · claimed → review
- Head: 93cf43206 on `tsl/T-P6-357`, two commits on 2420b3b61.
- Did:
  1. New `packages/front/src/comments.ts`: the comments of a file, from its syntax tree and TypeScript's scanner. The tree says where the texts stand that the scanner misreads (a string, for JSX; the later pieces of a template; a regular expression; a JSX text), and the scanner reads the rest. `specs.ts` and `trust.ts` both ask it.
  2. Which comments suppress an error is the checker's rule, compared with the checker itself for 42 forms: block comments count, and only their last line does.
  3. The result of `extractProgram` has a new field `comments`, because `attachSpecAnnotations` reads it after the project is closed.
- Red before the fix: main gives `TSL-E261` at five lines of the fixture and counts six suppressions. Now there is no refusal and one suppression, the real one.
- Nothing lost: 734 programs compared with their base, TSIR unchanged in all. `compare-outputs --package front` exits 1, because it reports the new field `comments` in each. All its lines were read without that field: no other difference. 1 program is new, the fixture.
- Mutants by hand: 25 of 25 killed. In the first round 5 of 27 lived: three lacked a test (now there: a JSX string that ends with a backslash, a closing tag, `n <//@ one`), and two were entries of a list that did nothing, now removed.
- Checks at the head: the five named test files 178 of 178; `source-readers`, `source-rows`, `static-steps`, `guards`, `projects`, `gate-readers`, `check-plan --touches-diff` (12 paths) and `affected-tests` exit 0, but for the three listed known failures in the last. The mutants ran at b82f4156b, before the last rebase, which the range-diff shows as "=". No full check was run (§9.2).
- Deviations: `.plan/mutation-scope.json` was added to `touches`; the new source file is in `front-core`.
- Next: review by a868d9042a7000864, then a7951d5ea849e3dc6 lands it.
