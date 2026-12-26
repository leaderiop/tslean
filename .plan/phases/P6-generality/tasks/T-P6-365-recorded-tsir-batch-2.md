---
id: T-P6-365
title: "Move translator tests onto recorded TSIR, batch 2 of 6"
phase: P6
lane: translate
status: done
owner: wf198-impl-T-P6-365
claimed_at: 2026-12-26T20:40Z
size: M
priority: critical-path
depends_on: [T-P6-363]
human_gate: null
touches:
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/support/conversion-rows.ts"
  - "packages/translate/test/convert-parity-end-to-end.test.ts"
  - "packages/translate/test/cross-module-ref.test.ts"
  - "packages/translate/test/date-intl-model.test.ts"
  - "packages/translate/test/date-local-time.test.ts"
  - "packages/translate/test/date-objects.test.ts"
  - "packages/translate/test/date-setters-local.test.ts"
  - "packages/translate/test/date-string-parse.test.ts"
  - "packages/translate/test/default-parameter-values.test.ts"
  - "packages/translate/test/derived-field-names.test.ts"
  - "packages/translate/test/derived-instance-names.test.ts"
  - "packages/translate/test/destructuring-declarations.test.ts"
  - "packages/translate/test/destructuring-defaults.test.ts"
  - "packages/translate/test/destructuring-parameters.test.ts"
  - "packages/translate/test/effect-callback-parameter.test.ts"
  - "packages/translate/test/effect-gen-emission.test.ts"
  - "packages/translate/test/effect-type-alias.test.ts"
  - "packages/translate/test/element-of-narrowed-unknown.test.ts"
  - "packages/translate/test/empty-array-local.test.ts"
  - "packages/translate/test/error-constructors.test.ts"
  - "packages/translate/test/es-global-functions.test.ts"
  - "packages/translate/test/exponentiation.test.ts"
  - "packages/translate/test/expression-chain-depth.test.ts"
  - "packages/translate/test/facade.test.ts"
  - "packages/translate/test/field-added-by-predicate.test.ts"
  - "packages/translate/test/field-name-capture.test.ts"
  - "packages/translate/test/field-named-union.test.ts"
  - "packages/translate/test/flag-dependent-types.test.ts"
  - "packages/translate/test/flow-conversions.test.ts"
  - "packages/translate/test/frac-search.test.ts"
  - "packages/translate/test/fresh-container-targets.test.ts"
  - "packages/translate/test/fresh-shapes.test.ts"
  - "packages/translate/test/function-expando-properties.test.ts"
  - "packages/translate/test/function-stored-in-a-written-list.test.ts"
  - "packages/translate/test/function-value-in-place.test.ts"
  - "packages/translate/test/gen-type-arguments.test.ts"
  - "packages/translate/test/generic-nil-alias.test.ts"
  - "packages/translate/test/index-eval-order.test.ts"
  - "packages/translate/test/index-of-a-literal-text.test.ts"
  - "packages/translate/test/index-semantics.test.ts"
  - "packages/translate/test/recorded/**"
  - "tests/translate-front-free.json"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-365 — Move translator tests onto recorded TSIR, batch 2 of 6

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
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T20:51Z · wf198-impl-T-P6-365 · claimed → in-progress → review
- Note: the assignment said "a reviewer requested changes" and that a worktree existed. Neither did: the task was `todo` with an empty log. It was worked as the new claim its notes also name.
- Did: 38 files read `recorded()`; `convert.test.ts` left the front end by a split; 39 of the 41 files of the batch no longer start it.
  - 38 files: the import, the call and one line `const recorded = …`; no line with `expect(` changed. 52 recordings and 38 lists are new. `facade` asks for its fixture ill-typed and well-typed; the refusal TSL-E006 of `expression-chain-depth` is a recorded refusal. One comment there said the extraction takes seconds; it does not any more.
  - `convert.test.ts` compared the translator with a live function of the front end (`missingOnWidening`), and no TSIR document holds that answer. The rows are now in `support/conversion-rows.ts`. `convert.test.ts` holds the translator to them, `convert-parity-end-to-end.test.ts` the front end, so a new row is checked on both sides. The four parity `expect` calls moved word for word.
- Left: `flatmap-result.test.ts`, held by T-P6-293 (still in `toMove`; added to the last batch, T-P6-369, by a plan commit). `generic-type-declarations.test.ts` was moved by T-P6-363. Both left `touches` in the claim commit.
- Acceptance:
  - same tests and assertions: `npx vitest run --maxWorkers=4 <the 39 files>` before (on main) and after → exit 0 both, 373 tests, the same names per file. `expect(` in the text: equal in each of the 38; `convert` 93 → 89, and 4 in the parity file (56 tests)
  - the run after was made with a `throw` as first line of `packages/front/src/extract.ts` (taken out again): the 39 files passed. `convert` lost some unused imports during that run, so it ran again with a `throw` in `ownership/exact.ts`: 134 passed, and the parity file failed, as it should
  - hand-made faults, each before and after the move, the same number of failing tests:
    - `shapes.ts` `captured.add(name)` removed → `field-name-capture`, 4 of 5
    - `facade.ts` `Date.new:time` always takes 0 → `date-objects`, 1 of 5
    - `expr.ts` the left side of `??` always `none` → `destructuring-defaults`, 2 of 6
    - `convert.ts` `absent.push(slot.name)` removed → `convert`, 25 of 134
    - `facade.ts` `Array.map:idx` → `mapM` → `facade`, 2 of 48
    - and in the front end: `widenRecord` (`ownership/exact.ts`) sees no missing field → before `convert`, 19 of 134; after `convert-parity-end-to-end`, 18 of 56 (the row of the unwrap ran twice in a `describe.each`, now once)
  - `tests/translate-front-free.json`: `toMove` 240 → 201, the 39 files; `endToEnd` has the parity file with its reason
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Implementer mutations: no guard or branch is new in the code. The list: the `endToEnd` entry removed, a moved file put back → `translate-front-free-guard`, red both times
- Gates, on the tree rebased onto main:
  - `node scripts/record-tsir.mjs --check` → exit 0, 55 recordings, 16.6 s (1-minute load 89); the directory is 884 KB on disk
  - the 17 static steps of §9.2 rule 3 → exit 3, their pass
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-365` → exit 0
  - `npx vitest run --maxWorkers=4` with `tests/*guard*`, `packages/*/test/*guard*`, `recorded-tsir`, `recorded-tsir-fresh`, `check-extract-callers`, `vitest-projects`, `test-tree-purity`, `longest-first-order`, `suite-record`, the parity file and the 39 files → exit 0, 62 files, 903 tests
  - not run: whole package suites and the full check (§9.2: the reviewer's and the sentinel's)
- Time of the 39 files, summed: 303 s before, 155 s after. One run each on a busy machine, so an indication only; the gain meant here is that they do not rerun on a front-end change
- Deviations:
  1. Two files the task did not name, by a `plan(amend)` on main before the edit: the parity test and the rows.
  2. The comment above `missingOnWidening` in `packages/front/src/ownership/exact.ts` still names `convert.test.ts` for the pairing. That file's header points to the parity test; the comment was left, because an edit there reruns the whole front suite.
- Regenerated artifacts: unchanged; no source of a package is touched. hub: none held. Flakes: none. Baseline-only: not applicable (no full check, §9.2)
- Open: T-P6-369 (`flatmap-result`)

### 2026-12-26T21:10Z · wf198-rev-T-P6-365 · review → done (approved, merge first §9.2)
- Diff: read whole. No tracker edit, no path outside `touches` on main. The 38 files change the import, the call and one line each, their `expect` lines are byte-equal. Every line of the old `convert.test.ts` is in one of the three new files, apart from imports and comments (compared as multisets of lines). `facade` asks for the ill-typed door by `{ illTyped: true }`, as it did with `extractProgram`.
- Acceptance, run again:
  - the 39 files on main → 373 tests; the 40 files on the branch → exit 0, 429: the same 373 names, none lost, plus the 56 of the parity file
  - `throw` as first line of `packages/front/src/extract.ts` → the 40 files stay green; the same in `ownership/exact.ts` → `convert` green, the parity file red
  - `node scripts/record-tsir.mjs --check` → exit 0, 55 recordings are what the front end gives, 19.0 s
  - `toMove` 240 → 201, held exact by `translate-front-free-guard`
- Mutations of my own, each over all files of the batch, on main and on the branch, with the same set of failing tests: `Date.parse` not monadic (1, `date-string-parse`); nested absent paths dropped in `rebuildRecord` (1, `convert`); a required slot the source lacks filled with `none` (2, `convert`); `setMinutes` with one optional argument (1, `date-local-time`); `parseFloat` → `isInteger` (3, `es-global-functions`); `indexOf` with SameValueZero (3, `facade`, `frac-search`). No survivor.
- Probes of the new parts: `missingOnWidening` always undefined → 18 of 56 parity tests red; a wrong `absent` in a shared row → red on both sides; `endToEnd` emptied → the guard red; a fixture edited without a new recording → `date-objects` red with the command to run.
- Deviations, judged: all accepted. The split of `convert` keeps both halves on the same rows. The comment in `ownership/exact.ts` names `convert.test.ts`, whose header leads to the parity test; it is outside `touches` and can be corrected by the next task that edits that file.
- Pre-merge gate, on the tree rebased onto f493a8ad4:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 337 files, 4717 tests, record 6979838095fc57ba
  - the 17 static steps → exit 3, their pass; `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-365` → exit 0
  - every source guard, the 8 files of the wave's list, `recorded-tsir-fresh`, `test-tree-purity` → exit 0, 25 files, 641 tests
  - after that main got plan commits only (`.plan`), so nothing ran again
- R4: no regenerated artifact is listed or changed. No source of a package changed, so no other check-step has a changed input.
- `pnpm check` exits 0: deferred to the sentinel (§9.2). baseline-only: not applicable (no full check). Flakes: none.
