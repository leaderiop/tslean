---
id: T-P6-630
title: "The last eight test files have no type error, and the list is empty"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-29T18:56Z
size: M
priority: normal
depends_on: [T-P6-629, T-P6-447, T-P6-452, T-P6-456, T-P6-512, T-P6-520, T-P6-573, T-P6-584, T-P6-587, T-P6-595, T-P6-599, T-P6-603, T-P6-613, T-P6-614, T-P6-622, T-P6-624, T-P6-329, T-P6-638, T-P6-645, T-P6-651]
human_gate: null
touches:
  - "tests/type-errors-open.json"
  - "tests/test-record.test.ts"
  - "tests/support/settings-left-out.ts"
  - "tests/check-test-types.test.ts"
  - "scripts/lib/test-record.mjs"
  - "scripts/check-test-types.mjs"
  - "scripts/check-steps/61-typecheck-tests.mjs"
  - "spec/process/definitions-of-done.md"
  - "spec/changes/CCR-EL-782.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-782
---

# T-P6-630 — The last eight test files have no type error, and the list is empty

> **Filed 2026-12-29T14:12Z under PROTOCOL §16** (O3) by obj-O7-rev-421, on the coordinator's order, as the second half of T-P6-629.

## Goal
`tests/type-errors-open.json` names no file, so every test in `tests/` and `features/` says of the code only what the compiler can confirm.

## Why
T-P6-629 repaired 49 of the 61 files. The 12 that are left had 174 errors and are held by the open tasks named in `depends_on`: a repair before those have landed makes conflicts for their branches.

## Instructions
1. A file can be repaired once the tasks that hold it have landed; small portions, as in T-P6-629.
2. The type is repaired. No cast, no `any`, no comment and no `!` silences an error. `tests/support/present.ts` ends a test that reads a part of what is missing.
3. A wrong type of a script is repaired in the script, in its JSDoc or its `.d.mts`, and what the script does stays the same. Add the script to `touches` then.
4. An error that shows a test which did not test what it says is told to the coordinator on its own, and repaired in a commit of its own.

## Amendment, 2026-12-29T18:58Z (obj-O7-rev-421, on the coordinator's order)
The four files that no other task holds (`compare-outputs`, `spec-changes`, `step-record`, `tsl-census-e2e`; 74 errors) are T-P6-651. The other eight have 81 errors. The authors of the tasks that hold them clear the errors of a file when they change it anyway; what is left then is repaired here.

## Amendment, 2026-12-31T11:59Z (obj-O7-rev-421)
The other seven files were cleared on main by the tasks that changed them; `test-record.test.ts` with 42 errors is the last. With it the list is empty and goes away, with `--write` and all that reads it: from then on any type error in a test is red. So `check-test-types.mjs`, its test, the title of step 61 and the row of the gate table (CCR-EL-782) change too.

## Acceptance criteria
- [x] The list is empty, and the check needs it no longer or says why it stays
- [x] Every changed test file was run
- [x] The handoff names each test that did not test what it says, or that there was none
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T12:16Z · obj-O7-rev-421 · in-progress → review
- **Landing:** `scripts/lib/test-record.mjs` changes, in comments only, and its text is in the key of every test record. So every test file runs once more after this lands. It belongs in a hold that runs everything anyway.
- Did: `test-record.test.ts`, the last file, has no type error (42 → 0 errors, 1 → 0 files in the list). Seven files of the task were cleared on main by others. The repairs are types: the parameters of `staticImports`, rows with names, a `null` that is written as a type, and `green`, which ends a row with the output of a run that was red where the row reads the record of a green one. No cast, no `any`, no `!`, no hiding comment.
- The list is gone: `tests/type-errors-open.json`, `--write` and `lowered`. Any type error in `tests/`, `features/` or `vitest.config.ts` is red (CCR-EL-782). `check-test-types.test.ts` has three tests in the place of seven about the numbers of the list; the eleven rows on "no answer" stay.
- From T-P6-495: the comment of `runEnvironment` names `TSL_TEST_COMMAND` as the one variable that a test gets and no key holds. From the review of T-P6-776: the command of the row "a program that is killed while it looks" has 55 s, below the 60 s of its row.
- A test that did not test what it says: none in this file.
- Acceptance: `node scripts/check-test-types.mjs` 0; one at a time, each 0: `check-test-types`, `test-record` (262 rows), `gates-on-the-repository`, `run-command`, `check-steps-fail`, `check-dod-table`, `spec-changes`, `test-variables`; the three checks of `spec/scripts/` and `spec-changes.mjs --check` 0; gate parts static-steps, guards, source-readers, documents, test-lists 0. Not run: the other test files that reach `test-record.mjs`, whose code is the same (they run at the landing), and `pnpm check` (the sentinel, PROTOCOL §9.2).
- Tree: a08395a5c on 7a4aca026, rebased since onto main without a conflict
- Baseline-only: no
- Probes: none (D-21)
- Regenerated artifacts: unchanged
- Flakes: none. By hand with the temporary folder in `/tmp`, 23 rows of `test-record.test.ts` are red ("looks behind mounts at a file whose place here is not known"), on main's version too (one row tried). With the folder in the worktree, as a gate has it, they are green.
- Evidence: this entry
- Deviations: 1. The list is taken away and does not stay empty.
- Open: 423 type errors are in files that this check does not judge, as before (`packages/` has step 60; `../qadi`, `src/`).
- Next: T-P6-495 has 17 calls in 4 files left, and no half sentence any more.

### 2026-12-31T12:26Z · obj-O1-rev-430 · review → done (head d967c9194)
- **Verdict:** approved, no repair asked.
- **Read:** the whole change. `judge` keeps `answerOf` as it was, so an answer that is none (options, a file that cannot be parsed, an end by a signal) stays red. In `test-record.mjs` only comments changed. In `test-record.test.ts` no row went and none expects less: `green` and `present` end a row earlier and say why.
- **Tried:** one planted type error in a new file of `tests/` and one of `features/`: red, exit 1, with file and line. The same behind `@ts-expect-error`: red ("hides errors from the compiler").
- **Without the list, nothing would show a test file that the compiler does not read.** So I compared what `tsc --listFilesOnly` reads with git: only the 10 files under `tests/fixtures/` are left out, as `tsconfig.tests.json` says.
- **Run on this head, one at a time through `low.mjs`, all green:** `check-test-types.mjs` (0 errors in the tests, 423 elsewhere), `test-record` 262, `check-test-types` 21, `gates-on-the-repository` 8, `check-dod-table` 8, `spec-changes` 60, `run-command` 20, `check-steps-fail` 32, and the static steps.
- **Landing:** in a hold that runs everything anyway, because the text of `test-record.mjs` is in the key of every record. After it a branch that brings a type error in a test is red, and one that still lowers `tests/type-errors-open.json` meets a conflict: take the file away.
- **Not run:** `pnpm check` (the sentinel, PROTOCOL §9.2). Whole suites: in the gate.
