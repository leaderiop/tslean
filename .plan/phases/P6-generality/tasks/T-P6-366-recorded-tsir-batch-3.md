---
id: T-P6-366
title: "Move translator tests onto recorded TSIR, batch 3 of 6"
phase: P6
lane: translate
status: done
owner: wf198-impl-T-P6-366
claimed_at: 2026-12-26T21:12Z
size: M
priority: critical-path
depends_on: [T-P6-363]
human_gate: null
touches:
  - "packages/translate/test/index-variant-narrowing.test.ts"
  - "packages/translate/test/json-parse-of-a-tag.test.ts"
  - "packages/translate/test/lambda-builders.test.ts"
  - "packages/translate/test/lambda-result-exactness.test.ts"
  - "packages/translate/test/lean-reserved-names.test.ts"
  - "packages/translate/test/library-member-by-key.test.ts"
  - "packages/translate/test/literal-alias-text.test.ts"
  - "packages/translate/test/literal-keyed-collections.test.ts"
  - "packages/translate/test/literal-keyed-lookups.test.ts"
  - "packages/translate/test/literal-or-record-union.test.ts"
  - "packages/translate/test/literal-tag-unions.test.ts"
  - "packages/translate/test/literal-union-keyed-record-access.test.ts"
  - "packages/translate/test/local-builder-rebinding.test.ts"
  - "packages/translate/test/local-types-scope.test.ts"
  - "packages/translate/test/lone-surrogate-literals.test.ts"
  - "packages/translate/test/long-function-body.test.ts"
  - "packages/translate/test/loops.test.ts"
  - "packages/translate/test/loose-equality-same-type.test.ts"
  - "packages/translate/test/map-get-interpreted.test.ts"
  - "packages/translate/test/map-size-write-back.test.ts"
  - "packages/translate/test/math-computed-member.test.ts"
  - "packages/translate/test/mixed-logical-condition.test.ts"
  - "packages/translate/test/module-statements.test.ts"
  - "packages/translate/test/mono-defaults.test.ts"
  - "packages/translate/test/name-capture.test.ts"
  - "packages/translate/test/named-unknown-list.test.ts"
  - "packages/translate/test/narrow-translator-refusals.test.ts"
  - "packages/translate/test/narrowed-constant.test.ts"
  - "packages/translate/test/narrowed-nilable-variant.test.ts"
  - "packages/translate/test/narrowed-to-nil.test.ts"
  - "packages/translate/test/narrowed-to-some-variants.test.ts"
  - "packages/translate/test/narrowing-filters.test.ts"
  - "packages/translate/test/narrowing-find.test.ts"
  - "packages/translate/test/negated-option-in-union-test.test.ts"
  - "packages/translate/test/nested-option.test.ts"
  - "packages/translate/test/never-nil-comparison.test.ts"
  - "packages/translate/test/nil-container-local.test.ts"
  - "packages/translate/test/lambda-builders-parity-end-to-end.test.ts"
  - "packages/translate/test/support/builder-frames.ts"
  - "packages/translate/test/support/recorded-tsir.ts"
  - "tests/recorded-tsir-fresh.test.ts"
  - "packages/translate/test/support/recorded-program.ts"
  - "packages/translate/test/recorded-tsir.test.ts"
  - "packages/translate/test/recorded/**"
  - "tests/translate-front-free.json"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-366 — Move translator tests onto recorded TSIR, batch 3 of 6

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
The test files of this batch no longer start the front end.

## Why
Each moved file stops rerunning when only the front end changes.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. Move each file with `recorded()`; the assertions do not change.
2. A file held by an active task is left in the list and named in the handoff; do not wait for it.
3. A file whose subject is the front end stays, with its reason, in the end-to-end part of the list.

## Acceptance criteria
- [x] The same number of tests and assertions before and after, per file
- [x] For five files of the batch, a hand-made fault in the translator is caught before and after
- [x] `tests/translate-front-free.json` is shorter by the files moved
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T21:52Z · wf198-impl-T-P6-366 · claimed → in-progress → review
- Note: the assignment said "a reviewer requested changes" and that a worktree existed. Neither did: the task was `todo` with an empty log. It was worked as the new claim its notes also name.
- Did: 37 of the 41 files of the batch read `recorded()`.
  - 36 files: the import, the call and one line `const recorded = …`. In `name-capture` also the walk over the fixtures, see below.
  - `lambda-builders` compared the translator with a live function of the front end (`admittedLocalBuilders`), and no TSIR document holds that answer. Its two parity tests moved word for word to `lambda-builders-parity-end-to-end.test.ts`; the names both files use are in `support/builder-frames.ts`.
- Two defects of the recorder that this batch met, fixed at their cause (`plan(amend)` on main before each edit):
  1. **A path in a comment counted as a file of the program.** `// … by `../../regex-literal.test.ts`` in a fixture made that test, and through it 105 source files of the front end, the translator and the CLI, part of the name. So each change of the translator would have renamed three recordings of `name-capture` and turned it red. Found because the run with a broken front end was red. `programInputs` now reads a file without its comments, apart from the two forms of `<reference>` and apart from JavaScript, where TypeScript follows imports in comments. What the rule might miss is still refused by the writer. Two older recordings have new names for the same reason (`cross-module-ref/core-heads`, `generic-type-declarations`). `tests/recorded-tsir-fresh.test.ts` used a comment before a specifier as its example of what the scan does not see; it now uses an escape.
  2. **A test that walks every fixture needed each new fixture on its own list.** T-P6-296 merged a fixture during this work and `name-capture` was red for it. New option `walked`: a program that has a recording need not be on the list of this test. One without a recording still fails, and the test names all of them at once (the recorder stops after 30 runs, and there are 216 programs).
- Left, all in T-P6-369 now (`plan(amend)`): `library-callback-flows` and `loud-emission-failures` (held by T-P6-293), `literal-at-a-record` (held by T-P6-218), `literal-node-text` (its move takes an entry off `scripts/check-extract-callers.mjs`, held by T-P6-390; what to do is written there).
- Acceptance:
  - same tests and assertions: `npx vitest run --maxWorkers=4 <files>` on main → exit 0, 231 tests in the 37 files; after → exit 0, 229, the same names, and the 2 others are in the parity file (green in the gate run below). `expect(` in the text: equal in each file; `lambda-builders` 29 → 22, and 7 in the parity file
  - the run after was made with a `throw` as first line of `packages/front/src/extract.ts` (taken out again)
  - hand-made faults, each on main and on the branch, with the same list of failing tests:
    - `expr.ts` `lt` emitted as `le` → `loops`, 5 of 12
    - `builders.ts` the block of a lambda is no frame → `lambda-builders` with its parity file, 4 of 7
    - `builders.ts` the body of a loop is no frame → `local-builder-rebinding`, 2 of 8
    - `names.ts` no name is quoted → `lean-reserved-names`, 3 of 4
    - `print.ts` a lone surrogate written as text → `lone-surrogate-literals`, 2 of 3
    - `lean-names.ts` invented names not kept off the source's → `name-capture`, 5 of 32
    - and in the front end, on the branch: `admittedLocalBuilders` admits nothing → the parity file, 2 of 2, and `lambda-builders` stays green
  - `tests/translate-front-free.json`: `toMove` 166 → 129, the 37 files; `endToEnd` has the parity file with its reason
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Implementer mutations, 18, all killed by `recorded-tsir.test.ts`:
  - 15 of the comment rule (each alternative of the pattern removed, the escape, a greedy block, a block on one line, nothing in place of a comment, JavaScript, both references) → the three new rows; two survived a first run and got a part of a row
  - 3 of `walked` (always, never, also without a recording) → "reads a walked program …" and "fails for a program that is not on the list …"
  - a planted fixture without a recording → `name-capture`, "over every translator fixture", red with the command
- Gates, on the tree rebased onto main 4caaf6fa4:
  - `node scripts/record-tsir.mjs --check` → exit 0, 347 recordings, 71.1 s; the directory is 5.5 MB on disk
  - the 17 static steps of §9.2 rule 3 → exit 3, their pass
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-366` → exit 0
  - `npx vitest run --maxWorkers=4` with `tests/*guard*`, `packages/*/test/*guard*`, `recorded-tsir`, `recorded-tsir-fresh`, `check-extract-callers`, `vitest-projects`, `test-tree-purity`, `longest-first-order`, `suite-record` and the parity file → **exit 1**: 479 passed, 1 failed, next line
  - **red on main, not of this task:** `tests/test-tree-purity.test.ts` "holds for every test-side .ts file" names `packages/front/test/receiver-mutation.test.ts:660, 661, 670`. The same test fails the same way in the primary checkout on main, and this branch does not touch `packages/front`. The last commit of that file is cce7c6089. Reported to the orchestrator
  - not run: whole package suites and the full check (§9.2: the reviewer's and the sentinel's)
- Time of the 37 files, summed: 522 s before, 140 s after. One run each on a busy machine, so an indication only
- Deviations:
  1. Six files the task did not name: the parity file, its names, the two files of the recorder and its two tests.
  2. `vitest.config.ts`: one row of `SPAWNING_TESTS` for the parity file (§8).
- Regenerated artifacts: unchanged; no source of a package is touched. hub: none held. Flakes: none. Baseline-only: not applicable (no full check, §9.2)
- Open: T-P6-369 (the four files left)

### 2026-12-26T23:20Z · wf198-rev-T-P6-366 · review → done · approved
- Diff against Deliverables, Out of scope, Pitfalls and §7: 35 files change only the import, the call and `const recorded`; `lambda-builders` and `name-capture` as the handoff says. No `src` of a package is touched. Tracker diff empty; `node scripts/check-plan.mjs --touches-diff T-P6-366` → exit 0. The deviations are justified: each file was added by `plan(amend)` before its edit, and both recorder fixes are the general rule.
- Acceptance, run again in a worktree of my own:
  - the 37 files with a `throw` as first line of `packages/front/src/extract.ts`: 229 tests, 227 passed, 2 failed (`lean-reserved-names` "the committed token table …", `mono-defaults` "control: …"). Both were the first Lake build of the fresh worktree, started by several processes at once (`error: no such file or directory … Effect.olean`); the two files then passed, 7 of 7, with the same `throw` in place (load 68). No file starts the front end
  - `expect(` and `it(` in the text, main against branch: equal in each file but `lambda-builders` (29 → 22 and 8 → 6; the 7 and the 2 are in the parity file)
  - hand-made faults of my own, on nine files with the tests of main and with those of the branch, the same list of failing tests in both: `add` emitted as `sub` (lambda-builders, local-builder-rebinding, loops, map-size-write-back, mixed-logical-condition, module-statements and others), `gt` as `ge` (loops, map-size-write-back, math-computed-member, nested-option), `builders.ts` the blocks of an `if` are no frame (literal-keyed-lookups, local-builder-rebinding, map-size-write-back). Two more faults (`ne` as `lt`, `mapEntries` empty) are seen by neither
- Mutations of the recorder, 10, on `recorded-tsir.test.ts`: 7 killed at once, 3 survived and got rows **added by the reviewer**, each now killed: the JavaScript rule for `.mjs`/`.cjs` only as `.js`, and without `.jsx` → the row of a JavaScript file now has all four kinds; `<reference types>` with a subpath not cut to its package → a line `sub/client` in the row of the references
- Probes: `record()` on seven more programs (quotes, slashes and ticks in regular expressions, nested templates, a comment in an import type, JSDoc in TypeScript, `types="./local"`): the name holds what TypeScript read, or the writer refuses to record it (`/[//]/` before an import on the same line). TypeScript 7 does not resolve `types="./local"`, so leaving it out is right
- Rebased twice over T-P6-218, T-P6-367, T-P6-362 and T-P6-389. One conflict, `tests/translate-front-free.json`: both batches off the list, three end-to-end entries. `node scripts/record-tsir.mjs --all`: 14 written, 3 dropped (T-P6-218 changed what the front end gives for literals of unknown values; the names of T-P6-367 that a comment had made), and the new fixture `literal-of-unknown-values` recorded for `name-capture`
- Pre-merge gate on the rebased tree:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → RECORDED, exit 0, 4786 passed (4786), files 342 passed (342); record 5ed64e3222797917, tree e5ad80acba3eaa24
  - an earlier run on the tree before the last recording: 4785 passed, 1 failed, `name-capture` "over every translator fixture", for the missing recording of `literal-of-unknown-values`; made, see above
  - the 17 static steps → exit 3, their pass; `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs` → exit 0
  - `tests/recorded-tsir-fresh.test.ts`, `recorded-tsir`, `name-capture`, `vitest-projects`, the front-free guard → exit 0, 113 passed
  - the source guards, the extra files of the wave and `test-tree-purity`: 653 passed, 1 failed, `test-tree-purity` "holds for every test-side .ts file" on `packages/front/test/receiver-mutation.test.ts`, red on main alone too and fixed there by 718587e1f; after the rebase onto it `npx vitest run tests/test-tree-purity.test.ts tests/unsound-programs-open-tasks.test.ts` → exit 0
- To know for tasks in progress: `name-capture` walks every fixture, so a branch that adds or edits a fixture whose own test still starts the front end (the `arriving` list) must run `node scripts/record-tsir.mjs packages/translate/test/name-capture.test.ts` after its rebase; the test says so
- `pnpm check` exits 0: deferred to the sentinel (§9.2). Baseline-only: not applicable. hub: none held
- After the suite T-P6-369 merged (tests, recordings and the list only). Rebased; conflicts in the list and in recordings both had made again; `node scripts/record-tsir.mjs --all` → 0 written, 0 dropped. Run again: the 36 test files of T-P6-369, the source guards, the recorder's tests, `name-capture`, `lambda-builders` and its parity, the front-free guard, `test-tree-purity`, `unsound-programs-open-tasks` → exit 0, 581 passed in 61 files; the static steps → exit 3, their pass. `toMove` is 91 → 54
