---
id: T-P6-697
title: "A contract that ts-lean does not read is named in the report, wherever it stands"
phase: P6
lane: front
status: review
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
