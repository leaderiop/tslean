---
id: T-P6-364
title: "Move translator tests onto recorded TSIR, batch 1 of 6"
phase: P6
lane: translate
status: review
owner: wf198-impl-T-P6-364
claimed_at: 2026-12-26T20:40Z
size: M
priority: critical-path
depends_on: [T-P6-363]
human_gate: null
touches:
  - "packages/translate/test/alias-variant-order.test.ts"
  - "packages/translate/test/annotated-pattern.test.ts"
  - "packages/translate/test/array-claimed-nils.test.ts"
  - "packages/translate/test/array-index-callbacks.test.ts"
  - "packages/translate/test/at-call.test.ts"
  - "packages/translate/test/binder-of-a-number-field.test.ts"
  - "packages/translate/test/block-lambda.test.ts"
  - "packages/translate/test/call-callee-guard.test.ts"
  - "packages/translate/test/call-result-provenance.test.ts"
  - "packages/translate/test/callback-recursion.test.ts"
  - "packages/translate/test/callee-option-unwrap.test.ts"
  - "packages/translate/test/capture-read.test.ts"
  - "packages/translate/test/cast-option-unwrap.test.ts"
  - "packages/translate/test/checker-string-fidelity.test.ts"
  - "packages/translate/test/claimed-nil-constant.test.ts"
  - "packages/translate/test/claimed-rest-parameter.test.ts"
  - "packages/translate/test/class-heritage.test.ts"
  - "packages/translate/test/class-member-kinds.test.ts"
  - "packages/translate/test/clock-reads.test.ts"
  - "packages/translate/test/collection-constructors-annotated.test.ts"
  - "packages/translate/test/collection-constructors.test.ts"
  - "packages/translate/test/concatenation-of-many-parts.test.ts"
  - "packages/translate/test/constant-alias-name.test.ts"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/constant-false-tag-cast.test.ts"
  - "packages/translate/test/constant-from-plain-object.test.ts"
  - "packages/translate/test/constant-held-function-call.test.ts"
  - "packages/translate/test/constant-initialiser-16.test.ts"
  - "packages/translate/test/constant-initialiser-17.test.ts"
  - "packages/translate/test/constant-kernel-budget.test.ts"
  - "packages/translate/test/constant-long-text.test.ts"
  - "packages/translate/test/constant-names-function.test.ts"
  - "packages/translate/test/constant-record-lambda-field.test.ts"
  - "packages/translate/test/constant-undefined-field.test.ts"
  - "packages/translate/test/container-reads.test.ts"
  - "packages/translate/test/recorded/**"
  - "tests/translate-front-free.json"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-364 — Move translator tests onto recorded TSIR, batch 1 of 6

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
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T20:56Z · wf198-impl-T-P6-364 · claimed → in-progress → review
- Note: the assignment said "a reviewer requested changes" and that a worktree existed. Neither did: the task was `todo` with an empty log. It was worked as the new claim its notes also name.
- Did:
  - 35 test files read `recorded(…)`: the import of the front end is gone, `extractTypeValid(x, { repoRoot: REPO })` is `recorded(x)`, `extractProgram(x, …)` is `recorded(x, { illTyped: true })`. No line with an `expect` changed. Four files lost the import of `REPO` they no longer use; two comments that named the untyped door say how it is reached now.
  - 120 new recordings and 35 lists under `packages/translate/test/recorded/`, made by `node scripts/record-tsir.mjs <the 35 files>`; no recording was edited by hand.
  - `tests/translate-front-free.json`: `toMove` 240 → 205.
- Not moved, held by an active task (instruction 2), left in `toMove` and added to the touches of T-P6-369:
  - `array-of-nils-into-unknown` (T-P6-218)
  - `array-sort`, `array-to-sorted`, `claimed-element-types`, `container-of-a-claimed-record` (T-P6-293)
- `constant-line-sites` left the touches in the claim: T-P6-363 had moved it.
- No file of the batch is about the front end, so `endToEnd` stays empty. `constant-calls-function` and `constant-initialiser-17` each hold rows about which projects the type-valid door refuses: the refusal is recorded, and the freshness test runs the front end on it again.
- Acceptance:
  - tests and assertions per file: the 35 files run on the base (41000c226) and on the branch with a scratch config whose `afterEach` writes `expect.getState().assertionCalls` for each test: 522 tests and 11,076 assertions in both, and the two lists of (file, test, assertions) are equal. The run on the branch had a `throw` as first line of `packages/front/src/extract.ts`: all 35 files passed, and the control `container-of-a-claimed-record` (not moved) failed with it. Taken out again, `git status` clean
  - a fault made by hand in the translator, the whole test file on the base and on the branch: the same tests fail with the same first line of the message, exit 1 each time

    | File | Fault | Red |
    |---|---|---|
    | `constant-calls-function` | `funs.ts`: the refusal of the dead zone never fires | 22 of 65 |
    | `constant-initialiser-17` | `funs.ts`: the refusal of a constant outside the model never fires | 4 of 11 |
    | `clock-reads` | `funs.ts`: the refusal of a clock read in a constant never fires | 1 of 6 |
    | `class-heritage` | `facade.ts`: an error without a message is `construct`, not `constructEmpty` | 2 of 3 |
    | `array-index-callbacks` | `facade.ts`: `every` with an index maps to `someIdxM` | 1 of 3 |
    | `constant-long-text` | `model-run.ts`: `TEXT_LIMIT` nine times larger | 3 of 76 |
  - `tests/translate-front-free.json` is shorter by the 35 files: `tests/translate-front-free-guard.test.ts` → passed
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Time of the 35 files, 4 workers, one run each on the busy machine: 95 s → 54 s, processor 363 s → 153 s (user and system). The two runs were not at the same load: an indication, not a measurement.
- Freshness: 123 recordings, `--check` 46 s at a load of about 60 with 8 jobs.
- Gates, on the tree rebased onto f493a8ad4:
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-364` → exit 0
  - `node scripts/record-tsir.mjs --check` → exit 0
  - the 17 static steps of §9.2 rule 3 → exit 3, their pass
  - `npx vitest run --maxWorkers=4` with the 35 files, `tests/*guard*`, `packages/*/test/*guard*`, `recorded-tsir`, `recorded-tsir-fresh`, `check-extract-callers`, `vitest-projects`, `test-tree-purity`, `longest-first-order`, `suite-record` → exit 0, 56 files, 982 tests
  - not run: whole package suites (the reviewer's) and the full check (the sentinel's); no generator, no input of one changed
- Baseline-only: not applicable (no full check, §9.2)
- Probes: no guard, branch or refusal is added, so there is no mutant of the diff; the faults above are of the translator
- Regenerated artifacts: unchanged. hub: none held. Flakes: none.
- Deviations: none.
- Open: the reason of `constant-calls-function` in the list of `scripts/check-extract-callers.mjs` says eight fixtures use the untyped door; the test has had 13 since before this task and pins them itself. Only the wording is old, and T-P6-390 holds that file.
- Next: T-P6-365 also takes lines off `toMove`; the second to merge keeps both removals.
