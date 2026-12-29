---
id: T-P6-357
title: "Text that starts a line with `//@` inside a template literal or a block comment is read as a specification: TSL-E260 or TSL-E261"
phase: P6
lane: front
status: done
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
  - "packages/front/test/alias-chains.test.ts"
  - "packages/front/test/support/annotations-in.ts"
  - "packages/front/test/fixtures/specification-text/**"
  - "fixtures/README.md"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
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

### 2026-12-29T15:23Z · obj-O9 · review → review
- Head: ba08e5f97 on `tsl/T-P6-357`, one new commit on the reviewed 93cf43206; the base is the same.
- **The fault** (found by a868d9042a7000864): `specs.ts` read the file a second time and looked its places up in the checker's text. For a file with two byte order marks, with the bytes of a surrogate, or in UTF-16 the two texts differ, and a specification behind that point was dropped without a word.
- **The repair**: the annotations are read once, in the checker's text, while the project is open. The result of `extractProgram` carries them as `annotations` instead of the places as `comments`; a module without one has no entry. So `attachSpecAnnotations` reads no source file any more.
- **Places**: in a file with a byte order mark a place on an annotation is one less than before, as it is for every other span: the checker leaves the mark out.
- **UTF-16**: such a file lost its specification on the base too. Now it keeps it.
- Tests: six files with odd bytes keep both specifications; three of the rows are red on 93cf43206. The row for a source that is gone in `mutation-specs-effects-specs.test.ts` changed: nothing reads the file again, so its annotations count as they were extracted.
- Checks at the head: `tsc` 0; `specification-text` 60 of 60; the 19 files of the reviewer give what the base gives, but for UTF-16; 6 more mutants by hand killed. A seventh lived: it takes away the wording of an internal error. The 30 programs with `//@` in a file were compared: no TSIR changed, and the only difference is the new field. The task's own checks and `affected-tests` exit 0, but for the three listed known failures. No full check was run (§9.2).
- Next: a868d9042a7000864 looks at the new commit, then a7951d5ea849e3dc6 lands it.

### 2026-12-29T15:25Z · obj-O1-rev-430 · review → done (head ba08e5f97)
- **Did:** read the source of all three commits whole. The fault that I found at 93cf43206 is repaired: one text serves for the places and for the annotations.
- **Acceptance:** the first three boxes are met. `pnpm check` is deferred to the sentinel (§9.2).
- **Tree:** ba08e5f97 on main's 2420b3b61. Main has only plan commits since then.
- **Recordings:** none changed. The comparison of the outputs is the author's (734 programs at 93cf43206, the 30 with `//@` at this head); I did not repeat it.
- **Probes:** 1620 programs against the checker itself (at 93cf43206; the rule for a suppression has not changed since): 45 places, 9 markers, 4 line ends; 84 were no valid programs. No real suppression is lost. Six count one more than the checker, each with a blank line made of U+2028 below the comment; the assumption is then needless, not missing. 19 files with odd bytes, regular expressions, template types and deep code at this head: as on the base, but UTF-16 keeps its specification now.
- **Mutants:** by the author only: 25 of 25, and 6 of 7 of the repair. The seventh takes away the wording of an internal error; accepted.
- **Commands:** `tsc -p packages/tsconfig.json` 0; the five test files of the task 183 of 183; `alias-chains` 17 of 17.
- **Not run by me:** `affected-tests`, which the author ran at this head; the whole front suite; a full check.
- **Limits:** `compare-outputs --package front` against a base without this commit lists every program as changed, because of the new field `annotations`.
- **Valid for:** this head, and one move in which range-diff shows only "=".
- **Baseline-only:** none. **Regenerated artifacts:** none. **Flakes:** none.

### 2026-12-29T17:11Z · landing-2 · two repairs before the landing
- **`annotations` is a list of pairs and no Map** (found by obj-O1-rev-430): `canonicalText` of T-P6-520, on main since the approval, refuses a Map, so no extraction would have been noted. `tests/noted-extractions.test.ts` had 6 red rows and has none. What the front end finds does not change.
- **`specification-text.test.ts`** writes its configurations with `programConfig`; `program-config.test.ts` was red.
- **Ran, green:** 12 test files, 287 tests: noted-extractions, specification-text, comments-and-checker-panic, program-config, alias-chains, the four mutation-specs-effects files, specs, specs-scratch, specs-wiring; `tsc -p packages/tsconfig.json`. **Not run:** the whole front suite, `compare-outputs`.

### 2026-12-29T19:06Z · landing-2 · done → review: `annotations` is no part of the result
- **Why:** the landing sent the branch out, because 485 recordings of the translator's tests moved. They were made again in a copy: without the field `annotations`, all 485 are equal to those on main, and in 469 of them it was an empty list. No reader of a recording uses it.
- **The change:** `ExtractResult` has no field `annotations` any more. `extract` hands the blocks to `attachSpecAnnotations` as an argument, a Map again. The two test files that call it themselves get the blocks from `annotationsIn` (`packages/front/test/support/annotations-in.ts`, new). What the front end finds does not change.
- **Ran, green:** `record-tsir --check`: all 504 recordings are what the front end gives; ten test files, 901 tests: alias-chains, mutation-specs-effects-specs, specification-text, comments-and-checker-panic, specs, specs-scratch, specs-wiring, program-config, front-hygiene, noted-extractions; `tsc -p packages/tsconfig.json`; `check-test-types`.
- **Not run:** the whole front suite, `compare-outputs`, mutants.
- **Next:** a868d9042a7000864 looks at this commit, then landing place 2 takes it.

### 2026-12-29T19:08Z · obj-O1-rev-430 · review → done (head b80d84ef2)
- **Did:** read the new commit. The blocks go from `extract` to `attachSpecAnnotations` as an argument and stand in no result; they are still read once, from the text that the checker has. My review of the commits before it holds: the author's range-diff over main 1c0d0dd1b shows "=".
- **Acceptance:** as in my first review; all boxes but `pnpm check`.
- **Tree:** /home/yopu/Project/Perso/tsl-O1-rev-448, detached.
- **Probes, mutants:** none new; no rule of the front end changes.
- **Commands:** `specification-text`, `mutation-specs-effects-specs`, `alias-chains`, `program-config`, `noted-extractions` 169 of 169; static steps green.
- **Not run by me:** `record-tsir --check` (the author: 504 recordings unchanged), the whole front suite, `pnpm check`, macOS, Windows.
- **Limits:** `annotations-in.ts` counts every `//@` line as a comment. It serves two tests that call `attachSpecAnnotations` themselves, and no text in them hides one.
- **Recordings, regenerated artifacts, flakes, baseline-only:** no recording moves.
- **Valid for:** this head, and one move whose range-diff shows only "=".

### 2026-12-29T21:46Z · landing-2 · the pinned list of the mutation scope names `comments.ts`
- `.plan/mutation-scope.json` has `packages/front/src/comments.ts` since the first commit of this task, and the list in `tests/mutation-scope.test.ts` did not: one of its rows was red on this branch. It has the entry and its reason now. Nothing else changes.
- Found by the guard of T-P6-645 on the stack of landing place 1, which runs that test among the first checks.

### 2026-12-29T23:36Z · landing-2 · a file with very many comments took time by the square
- **What was wrong:** `scanTsIgnoreComments` in `packages/front/src/trust.ts` went through the whole list of comments for each line. 600,000 comments took 114.5 s of processor time, the limit of the row in `packages/front/test/scale-sweep.test.ts` is 75 s. Now each comment is passed once (74a1bc73a).
- **Numbers, processor time of the whole vitest run of that row:** main 81822377a 7.8 s; this task before the repair 119.0 s; after it 6.8 s.
- **Why the review and the touched tests did not see it:** `scale-sweep.test.ts` was not among the files that anybody asked for before the gate. No touched test has a file of this size, and nobody asked how the time grows. The row was there and red the first time the whole front suite ran. A task that changes how the text or the comments of a file are read has to run `scale-sweep.test.ts` before its review.
- **Ran on the repair, on the stack with T-P6-635, 636, 660, 528 and 633:** `specification-text`, `comments-and-checker-panic` and the trust tests, 484 of 484; `record-tsir --check` exit 0, 504 recordings unchanged; static steps and guards exit 0.
- **Not run:** the whole suites (in the joint gate), `pnpm check`, mutants of the changed lines.
