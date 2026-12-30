---
id: T-P6-697
title: "A contract that ts-lean does not read is named in the report, wherever it stands"
phase: P6
lane: front
status: done
owner: obj-O6
claimed_at: 2026-12-30T14:22Z
size: M
priority: normal
depends_on: [T-P6-681]
human_gate: null
touches:
  - "tests/import-layers.test.ts"
  - "packages/front/test/support/refusal-projects.ts"
  - "tests/mutation-scope.test.ts"
  - ".plan/mutation-scope.json"
  - "packages/front/src/documented-contracts.ts"
  - "packages/front/src/comments.ts"
  - "packages/front/src/specs.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/member-specs.test.ts"
  - "packages/front/test/declared-values.test.ts"
  - "packages/front/test/unread-contracts.test.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/commands/extract.ts"
  - "packages/cli/src/pipeline/extract.ts"
  - "packages/cli/src/pipeline/target.ts"
  - "packages/cli/src/class-objects.ts"
  - "packages/cli/src/replay-target.ts"
  - "packages/cli/src/lean-comparison.ts"
  - "packages/cli/test/lean-comparison.test.ts"
  - "packages/cli/test/unread-annotations.test.ts"
  - "packages/cli/test/analyze-declared-values.test.ts"
  - "packages/cli/test/reliance-id-collision.test.ts"
  - "packages/cli/test/fixtures/analyze-declared-values/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/010-smt-analyzer.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-690.md"
  - "docs/cli.md"
kpis: [TSL-S3]
adrs: []
evidence: []
ccr: CCR-EL-690               # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-697 — a contract that is not read is named

> **Filed 2026-12-30 under PROTOCOL §16** (O6) by obj-O6 on the coordinator's order. A limit that T-P6-681 left.

## Goal
No contract that a user wrote is ignored without a word. One that ts-lean does not read is in the report with its place, and no counterexample is confirmed with an input that it can forbid.

## Why
T-P6-681 refuses by name each contract that begins with `//@` or `/*@`. Two forms are still ignored without a word; `docs/cli.md` says so, and no command does:
```ts
/** @requires n >= 1 */
export function f(n: number): number { … }   // the same with `// @requires n >= 1`
```
```ts
// api.d.ts
//@ requires n >= 1
export declare function g(n: number): number
```
Of the first, `analyze` can say REFUTED with `n = 0`, an input that the user forbade: a false REFUTED, as from the forms that T-P6-681 repaired.

## Read first
- `packages/front/src/specs.ts`: `annotationBlocks`, `strayContract`, `functionsAt`, `mayRequire`
- `packages/cli/test/unread-annotations.test.ts`: how a command names an annotation that was not read

## Instructions
1. Red first, with the real commands: each form above a function and above a member of a class, in `extract`, `analyze` and `verify`.
2. `@requires` is a tag of JSDoc too: `@requires module:x` names a module, and prose can have the word. Decide in the spec what counts as a contract, and count on `corpus/`, the fixtures and the examples how many comments it names that are none. Where it is not certain, say it without an error, and still confirm no input that the text can forbid.
3. Decide which declaration files are asked: those of the project, and whether those of a package. Nothing is extracted from them, so say what the contract is of: an implementation in JavaScript beside it, or an external that the program calls.
4. An `ensures` that is not read is named too; it forbids no input.

## Acceptance criteria
- [x] Each form is named with its file and its line, in the report of `extract` and `analyze`; a row per form.
- [x] With such a `requires` above it, a function is not REFUTED with an input that the text forbids; its row says why.
- [x] A comment that is no contract is not named: the rows of `@requires module:x`, of prose, and the count of instruction 2.
- [x] The sentence of `docs/cli.md` that says "Nothing is said about" these forms is gone.
- [x] Hand-applied mutants of the changed lines are killed.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T14:22Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- What names a contract to the user is spread over the command line's files: the row of the report (`replay-target.ts`, `class-objects.ts`), the advice (`lean-comparison.ts`) and the extraction step (`pipeline/`). They join `touches`; `annotation-places.ts` does not change.

### 2026-12-30T15:35Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches` gets `.plan/mutation-scope.json`: the new file `packages/front/src/documented-contracts.ts` belongs to `front-core`, and the test that pins the list.

### 2026-12-30T15:06Z · obj-O6 · claimed → review
- Did: a contract in the words of a comment (`@requires …`, `@ensures …` in `/** */`, `/* */` or `//`) that has an operator or the name of a parameter is named with its line, advisory `TSL-E264`; after such a `requires` the function has unread inputs, so `analyze` confirms no counterexample of it. `//@` in a declaration file of the project is `TSL-E261`, with what the declaration is of. `module:x`, an empty text and a name in quotation marks or braces are nothing; other prose directly above a function is not named, but the row of that function quotes it.
- Acceptance: the first five met. `pnpm check` is the sentinel's.
- Tree: 8e783aa2fd7465401d94c91a0b9ce62601f4f48b (code head before this entry).
- Baseline-only: the group `source-readers` is red in two rows, `spread-calls` (five spreads) and `vitest-projects` (322 tests that reach a child process), both in `lower/module-init.ts` and `lower/visible-calls.ts` of the early T-P6-521 that this branch stands on. This task changes neither file. 10 rows of `reliance-id-collision` are red for the same reason: that T-P6-521 adds `a:unread-code.debugger`, and the test file on main expects it. On main T-P6-521 is the later text, without the spreads.
- Probes: red with the real commands on the old code: `extract` silent, `analyze` REFUTED at an input that the comment forbids. Count: no comment with such a tag in 3,708 tracked sources and 6,105 installed `.d.ts`, but for the tests of ts-lean itself. 13 mutants by hand: 12 killed; "the first of two comments" survived, a row was added, and it is killed.
- Regenerated artifacts: one recording; `record-tsir --check`: 518 recordings are what the front end gives.
- Flakes: none seen.
- Evidence: 35 related test files, 1,430 passed and the 10 above red; `tests/mutation-scope.test.ts` 4 passed; gates `static-steps`, `guards` and `source-rows` green on this tree.
- Deviations: none.
- Open: the branch stands on the reviewed T-P6-681 (ba2cedd43), which is not on main; it lands after it. A merge with today's main has conflicts, nearly all from that branch.
- Next: review.

### 2026-12-30T15:09Z · obj-O6 · the move onto a6bbd3f18
- The three code commits stand on a6bbd3f18 (`tsl/RC-703`), which has T-P6-681 and the later T-P6-521. No text of a source file changed in the move; one deleted recording was no longer there. Tree of the code: e0db41792559f68f307f7018f2b1d824872e3ca3.
- The 12 rows that were red on the early T-P6-521 are green there: 10 of `reliance-id-collision`, `spread-calls` and `vitest-projects`. With the seven files of this task and `mutation-scope`: 10 files, 112 passed.

### 2026-12-30T15:46Z · obj-O6 · after the review of a868d9042a7000864: the rule is turned round
- Did: a contract word anywhere in a comment that belongs to a function counts as unread (over empty lines, and in the `//` lines that follow): it is named (`TSL-E264`), and a `requires` holds back the counterexamples of that function. What is free is a list of things known to ask nothing that is unread, each with a row, and none when the text speaks of a parameter: the same condition in a `//@` line that was read, compared token by token but for a point or semicolon at its end; prose, when a `//@` line with that tag was read; the name of a module, a path, `node:x`, `@scope/name` or a name the file imports; the text of a version in a comment about the whole file. The table is in spec 008.
- The findings of the review: the 4 false REFUTED and the 3 needless losses have rows, and his 75 forms of a comment give the intended answers. The time is in proportion to the text, with a row.
- Held back in the 764 programs and the corpus, before and after: no counterexample. No program of them has a contract word in a comment but this task's own fixture (`said.ts`), so the numbers say that nothing is lost there, and nothing about how the rule does on real contracts.
- Acceptance: 17 test files of the subject → exit 0, 378 passed. `static-steps`, `source-readers`, `guards`, `source-rows` → 0. `record-tsir --check` → 520 recordings are what the front end gives. `compare-outputs` a6bbd3f18 → 64ddd5466, front: 1 of 764 programs changed, the fixture; the two commits after it add rows and read the name of an import without a comparison of texts.
- Tree: 0fc049d2d8e8c447f714bdeea635668fb3622b5a (code head before this entry).
- Baseline-only: none; the red rows of the first entry are green on a6bbd3f18.
- Probes: 21 mutants by hand, all killed, three of them after new rows (where a tag begins, a text below, the end of it).
- Regenerated artifacts: one recording.
- Flakes: none seen.
- Deviations: none.
- Open: other words of a contract (`@pre`, `@invariant`) are not looked for, as spec 008 says. A `/** @requires */` behind a `=` still counts for each function that the statement makes.
- Next: review.

### 2026-12-30T17:36Z · obj-O6 · after the second review of a868d9042a7000864: the whole text has a known form
- Did: an exemption holds only if the whole text of the comment entry, all its lines, has a known form. Module: exactly one name or path (also in backquotes or as a link), and an imported name only when no parameter and no field of one has it. Version: exactly `<known tool or imported package> <comparison> <version>`, in a comment about the file; the name is compared with those of parameters without regard to capitals. Prose that a read `//@` settles: without a number, a comparison or mathematical sign, and without the name of a parameter, a field of its type however deep (also of another module), or `result`. In every other case the counterexample is held back and the line is named.
- Rows: one for each finding, and one for each exemption with one word too many, in `unread-contracts.test.ts`.
- Held back in the 764 programs and the corpus, again: no counterexample before, none after. No program but this task's own fixture (`said.ts`) has a contract word in a comment, so this shows that nothing is lost there and says nothing about real contracts. `compare-outputs` a6bbd3f18 → 42c4f8161, front: 1 of 764 programs changed, that fixture.
- Acceptance: on 42c4f8161: `static-steps`, `source-readers`, `guards`, `source-rows` → 0 (`source-rows` on the second run, see Flakes); `record-tsir --check` → 520 recordings are what the front end gives; `unread-contracts`, `unread-annotations`, `analyze-declared-values` → 34 passed. On 12d7c6e1f, before the last commit: 30 test files of the subject, 1,216 passed.
- Tree: a5f87d97f46b2fa648712627c63bf6677490ccc8 (code head before this entry).
- Baseline-only: none.
- Probes: 17 mutants by hand on 1708d84ea: 13 killed, 4 survived. Two of them have rows now and are killed (names that only the source has; the names of another module in the diagnostic); the other two were lines that did nothing, and they are gone (the parameters of the TSIR, which are in the source; the tag of a union, which its records name). Two more for the capitals, both killed.
- Regenerated artifacts: one recording (`analyze-declared-values`).
- Flakes: `source-rows` was red once on 42c4f8161: "check-assumptions.d.mts names what its script exports" passed its limit of 30 s at a load of about 100. This task does not touch that script or its test. Green on the next run.
- Deviations: 4cd96b3be, by the coordinator's word: `reliance-id-collision.test.ts` gives its project a `package.json`. It had 11 red rows on main too when `TMPDIR` is outside the repository; green now in both places.
- Open: `n positive` beside `//@ requires n > 0` counts as unread now, the price of the rule. Other words of a contract (`@pre`, `@invariant`) are not looked for, as spec 008 says.
- Next: review.

### 2026-12-30T17:37Z · obj-O1-rev-430 · review → done (head 375035344)
- **Did:** read the whole change in three rounds (09d26231e, 12d7c6e1f, 42c4f8161). Three exemptions at 09d26231e were too wide (a module name with prose behind it, any text with "version", symbols counted as prose) and let a counterexample pass that the comment can forbid. Since 12d7c6e1f a text is free only when all of it has a known form; since 42c4f8161 `Node >= 1` is not free beside a parameter `node`.
- **Acceptance:** the first five criteria are met. Whole suites: in the gate.
- **Tree:** a5f87d97f46b2fa648712627c63bf6677490ccc8, the code of 42c4f8161; 375035344 adds only the entry above.
- **Probes:** 75 forms of a comment, and a second set of texts written against the exemptions, on 12d7c6e1f: no form is passed over in silence, and each attack is held back. A project of 8 functions with the real `analyze`: no counterexample is confirmed that its comment can forbid.
- **Commands:** on 42c4f8161: 16 test files, 785 passed (`unread-contracts`, `unread-annotations`, `analyze-declared-values`, `reliance-id-collision`, `spread-calls`, `vitest-projects`, `mutation-scope`, the guards of `front` and the readers of the sources, `program-config`, `lower-panic*`).
- **By the author, not repeated by me:** the static steps, `source-readers`, `guards` and `source-rows` on 42c4f8161; `record-tsir --check`; the count over the 764 programs; 30 test files on 12d7c6e1f; the mutants.
- **Not run by me:** a whole suite, a gate, `pnpm check`, mutants.
- **Limits:** no program of the corpus but this task's own fixture has a contract word in a comment, so how often the rule holds back a counterexample without need in real code is not known. `n positive` beside a read `//@ requires n > 0` is such a loss, and accepted. `@pre` and `@invariant` are not looked for (spec 008).
- **Recordings, regenerated artifacts, flakes, baseline-only:** as in the entry above; I saw no flake.
- **Valid for:** 375035344, and a move of it for which `git range-diff` shows equal patches or changed context only.

### 2026-12-30T18:40Z · obj-O6 · a row that the join of the round turned red
- `construct-coverage.test.ts` asks for a program, or a reason, for each code that the sources name. `TSL-E264` had neither: it refuses nothing, so it has a reason in `WITHOUT_A_PROGRAM` (`packages/front/test/support/refusal-projects.ts`). The page for users lists refusals and does not change. The fault was on this branch too; my choice of test files did not have that one.
