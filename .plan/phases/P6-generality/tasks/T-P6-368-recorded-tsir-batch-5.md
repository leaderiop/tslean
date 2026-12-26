---
id: T-P6-368
title: "Move translator tests onto recorded TSIR, batch 5 of 6"
phase: P6
lane: translate
status: done
owner: wf198-impl-T-P6-368
claimed_at: 2026-12-26T22:59Z
size: M
priority: critical-path
depends_on: [T-P6-363]
human_gate: null
touches:
  - "packages/translate/test/record-fn-field-error-type.test.ts"
  - "packages/translate/test/record-identity.test.ts"
  - "packages/translate/test/record-map-reads.test.ts"
  - "packages/translate/test/record-member-codec.test.ts"
  - "packages/translate/test/record-plain-map-reads.test.ts"
  - "packages/translate/test/reflection-on-const-object-literals.test.ts"
  - "packages/translate/test/refused-owner.test.ts"
  - "packages/translate/test/regex-literal.test.ts"
  - "packages/translate/test/regex-match-all.test.ts"
  - "packages/translate/test/regex-match.test.ts"
  - "packages/translate/test/result-annotated-variant.test.ts"
  - "packages/translate/test/schema-nested-record.test.ts"
  - "packages/translate/test/schema-tagged-struct.test.ts"
  - "packages/translate/test/set-has.test.ts"
  - "packages/translate/test/set-spread-beside-a-nil.test.ts"
  - "packages/translate/test/shadowed-unknown-narrowing.test.ts"
  - "packages/translate/test/shadowing.test.ts"
  - "packages/translate/test/shared-member-variants.test.ts"
  - "packages/translate/test/splice-rebinding.test.ts"
  - "packages/translate/test/spread-merge-optional.test.ts"
  - "packages/translate/test/string-includes.test.ts"
  - "packages/translate/test/string-or-array-unions.test.ts"
  - "packages/translate/test/string-or-date-union.test.ts"
  - "packages/translate/test/string-relational-comparison.test.ts"
  - "packages/translate/test/string-trim.test.ts"
  - "packages/translate/test/switch-default-only.test.ts"
  - "packages/translate/test/switch-scrutinee-once.test.ts"
  - "packages/translate/test/synthesized-names.test.ts"
  - "packages/translate/test/tag-of-a-claimed-variant.test.ts"
  - "packages/translate/test/tag-test-of-another-discriminant.test.ts"
  - "packages/translate/test/taken-nilable-elements.test.ts"
  - "packages/translate/test/tested-claimed-nil.test.ts"
  - "packages/translate/test/text-cast-to-a-tag.test.ts"
  - "packages/translate/test/throw-values.test.ts"
  - "packages/translate/test/truthiness-of-narrowed-unions.test.ts"
  - "packages/translate/test/truthiness.test.ts"
  - "packages/translate/test/typeof-of-narrowed-option.test.ts"
  - "packages/translate/test/typeof-value-in-constants.test.ts"
  - "packages/translate/test/unary-plus.test.ts"
  - "packages/translate/test/recorded/**"
  - "tests/translate-front-free.json"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-368 — Move translator tests onto recorded TSIR, batch 5 of 6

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
4. The 13 test files another task held at the claim, and `scripts/check-extract-callers.mjs`, are in [T-P6-397](T-P6-397-recorded-tsir-last-batch.md).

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

### 2026-12-26T23:31Z · wf198-impl-T-P6-368 · claimed → in-progress → review
- Note: the assignment said "a reviewer requested changes" and that a worktree existed. Neither did: the task was `todo` with an empty log. It was worked as the new claim its notes also name.
- Did: the 39 files of the claim read `recorded(…)` and no longer start the front end. Only the import, the call and one line `const recorded = …` change; no line with `expect` does. `REPO` was unused after it in `record-member-codec`, `set-has` and `switch-scrutinee-once` and left them. Recordings and lists are all by `node scripts/record-tsir.mjs`, none by hand. No file had to be split: none compares with a live function of the front end.
- Not moved, held by an active task at the claim (instruction 2), still in `toMove`: `rest-params`, `tuples`, and the eleven files T-P6-369 had left here. They are in the new T-P6-397, with the seven `arriving` files and with `false-theorems` and `unsound-programs`, which no batch named.
- Acceptance:
  - tests and assertions: a scratch config whose `afterEach` writes `expect.getState().assertionCalls` per test, on 350dff9cc and on the branch. 39 files, 199 tests, 2486 assertions in both, exit 0 before; the sorted lists of (file, test, assertions) are byte-equal
  - that branch run had a `throw` as first line of `packages/front/src/extract.ts`: the 39 files passed, and the control `rest-params` (not moved) failed with it, so the run exits 1. Taken out, `git status` clean
  - faults made by hand, one at a time, all 39 files on the base and on the branch, exit 1 each time, with the same red tests and the same first lines of the errors:

    | Fault in the translator | Red |
    |---|---|
    | `trim` is `trimStart` | `string-trim` 2 |
    | `NaN` is truthy | `truthiness` 1, `truthiness-of-narrowed-unions` 1 |
    | `includes` loses its position | `string-includes` 2, `regex-literal` 1 |
    | `shift` drops the last element | `taken-nilable-elements` 2 |
    | a default-only switch does nothing | `switch-default-only` 5 |
    | a plain object reads one fixed key | `record-plain-map-reads` 4, `record-map-reads` 1 |
    | `match` is `matchAll` | `regex-match` 2, `string-or-array-unions` 2 |

  - `tests/translate-front-free.json`: `toMove` is shorter by the 39 files; `tests/translate-front-free-guard.test.ts` → passed
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Found on the way: before T-P6-366 merged, `regex-literal`, `regex-match` and `regex-match-all` were red under every fault with "no recorded TSIR". A comment of their fixtures names the test file, so sources of the translator were part of the name of the recording. T-P6-366 corrects that at its cause; this branch waited for it, is rebased onto it, and the table is of the runs after that.
- Gates, on the tree rebased onto 5414bdaa3 (after it `main` has one plan commit only):
  - `node scripts/record-tsir.mjs --check` → exit 0, 383 recordings, 78.3 s
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-368` → exit 0
  - the 17 static steps of §9.2 rule 3 → exit 3, their pass
  - `npx vitest run --maxWorkers=4` with the 39 files, `tests/*guard*`, `packages/*/test/*guard*`, `recorded-tsir`, `recorded-tsir-fresh`, `check-extract-callers`, `vitest-projects`, `test-tree-purity`, `longest-first-order`, `suite-record` → exit 0, 61 files, 677 tests
  - not run: whole package suites (the reviewer's) and the full check (the sentinel's)
- Time of the 39 files, one run each side by side on a busy machine, so an indication only: 45.9 s before, 18.8 s after
- Implementer mutations: no guard, branch or refusal is added; the faults above are of the code under test
- Baseline-only: not applicable (no full check, §9.2)
- Regenerated artifacts: unchanged; no source of a package is touched. hub: none held. Flakes: none.
- Deviations: none
- Open: T-P6-397

### 2026-12-26T23:46Z · wf198-rev-T-P6-368 · review → done (approved, §9.2)
- Diff: the 39 test files change only their import, the call and `const recorded = …`; no line with `expect` changes. Tracker diff empty; `--touches-diff` → exit 0, 94 paths. The options carry over: `keepReceiverMutation` in `taken-nilable-elements`, and `root` for every program written to a temporary directory.
- Same tests, by an assertion counter of my own, on a clean worktree of df76be45d (exit 0) and on the branch with a `throw` as first line of `packages/front/src/extract.ts`: 39 files, 199 tests, 2486 assertions in both, the sorted lists byte-equal, no test with 0 assertions. The control `rest-params` failed at the `throw`, so that run exits 1.
- Faults of my own in the translator, not those of the implementer, all 39 files on base and branch, the same red tests and the same first lines of the errors each time:
  - a splice without a count deletes nothing → `splice-rebinding` 3
  - `typeof` of a union answers the first tag → 7 tests in 6 files. The first base run had one red more, `text-cast-to-a-tag`: parallel tests rebuilt the cold `.lake` of my base worktree and `TsLean.Loop` failed to build ("no such file"). After `lake build TsLean` in both worktrees, both sides have the same 7
  - a shadowing local keeps its source name → `shadowing` 1, `shadowed-unknown-narrowing` 1
  - a comparison of two strings swaps its sides → `string-relational-comparison` 4, `string-or-array-unions` 1
  - `Set.has` of a number takes the pure row → `set-has` 2
- Faults in the recordings, each red (exit 1): an entry taken off the list of `taken-nilable-elements`; an entry too many on that of `unary-plus`; a function added to the fixture of `set-has` without a new recording; the front end swaps the sides of `rel` → `record-tsir --check` names 7 stale recordings, two of them of this task. No survivor.
- Pre-merge gate, on `main` df76be45d (it did not move):
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 342 files, 4786 tests, record 95cda8d503c1dfb0
  - `node scripts/record-tsir.mjs --check` → exit 0, 383 recordings
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan` → exit 0
  - the 17 static steps of §9.2 rule 3, with `TSL_PARTIAL_OK=1` → exit 0, all passed
  - the source guards and the named files of the wave, with `check-extract-callers`, `suite-record`, `longest-first-order` → exit 0, 26 files, 679 tests
  - `tests/test-tree-purity.test.ts tests/unsound-programs-open-tasks.test.ts`, with the status `done` → exit 0
- `pnpm check` exits 0: deferred to the sentinel (§9.2). Baseline-only: not applicable. R4: no regenerated artifact is listed. Flakes: none in the gate.
- Deviations of the implementer: accepted. The files left are all in T-P6-397, which depends on their holders; the time (45.9 s to 18.8 s) is its one run and was not measured again.
