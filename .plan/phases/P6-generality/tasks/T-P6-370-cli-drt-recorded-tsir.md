---
id: T-P6-370
title: "CLI and DRT tests that only need TSIR read the recording"
phase: P6
lane: evidence
status: done
owner: wf198-impl-T-P6-370
claimed_at: 2026-12-26T22:49Z
size: M
priority: critical-path
depends_on: [T-P6-363]
human_gate: null
touches:
  - "packages/cli/test/cast-assumption-report.test.ts"
  - "packages/cli/test/clock-reads.test.ts"
  - "packages/cli/test/compiled-fixpoint.test.ts"
  - "packages/cli/test/counted-assumption-owner.test.ts"
  - "packages/cli/test/drt-class-heritage.test.ts"
  - "packages/cli/test/drt-class-member-kinds.test.ts"
  - "packages/cli/test/drt-class-type-positions.test.ts"
  - "packages/cli/test/drt-derived-field-names.test.ts"
  - "packages/cli/test/drt-generic-type-declarations.test.ts"
  - "packages/cli/test/drt-literal-tag-unions.test.ts"
  - "packages/cli/test/drt-local-time.test.ts"
  - "packages/cli/test/drt-primitive-unions.test.ts"
  - "packages/cli/test/drt-record-member-union.test.ts"
  - "packages/cli/test/drt-record-wider-value-plain.test.ts"
  - "packages/cli/test/drt-variant-shape-collision.test.ts"
  - "packages/cli/test/drt-zones.test.ts"
  - "packages/cli/test/effect-oracle-port-data.test.ts"
  - "packages/cli/test/function-input-register.test.ts"
  - "packages/cli/test/oracle-build.test.ts"
  - "packages/cli/test/pipeline.test.ts"
  - "packages/cli/test/smt-differential.test.ts"
  - "packages/cli/test/string-or-date-union.test.ts"
  - "packages/drt/test/clock-reads.test.ts"
  - "packages/drt/test/date-zones.test.ts"
  - "packages/drt/test/record-map-values.test.ts"
  - "packages/drt/test/record-plain-map-values.test.ts"
  - "packages/drt/test/zone-window.test.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/test/analyze.test.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/cli/src/pipeline/extract.ts"
  - "packages/translate/test/recorded/**"
  - "tests/translate-front-free-guard.test.ts"
  - ".plan/reports/P6-cli-test-inputs.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-370 — CLI and DRT tests that only need TSIR read the recording

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
Only the tests about the whole pipeline run the whole pipeline.

## Why
The CLI tests use 1,710 processor seconds of a full check, and about two thirds of them start both the front end and the translator.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. List every CLI and DRT test file with what it really checks and what it needs, slowest first.
2. Move the ones that check a report, a level or a comparison onto the recording; amend `touches` with the file names first.
3. Keep the comparison with Node on real TypeScript.

## Acceptance criteria
- [x] The table is in the report, with seconds before and after
- [x] No test about the pipeline as a whole was moved
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T23:47Z · wf198-impl-T-P6-370 · claimed → in-progress → review
- Did: 28 CLI and DRT test files read recorded TSIR (25 whole; `compiled-fixpoint`, `analyze`, `analyze-lean-replay` in part), 17 recordings and 28 lists added. `packages/cli/src/pipeline/extract.ts` loads the front end when it extracts, not when it is imported: `verify`, `drt` and the report reach it through the pipeline, so every test of a report depended on the front end. `runAnalyze` takes its extraction as a third parameter (default: the same one), as `runExtract` has it. `tests/translate-front-free-guard.test.ts` has a second part: 5 files of the two packages load the front end, each with its reason (39 before). `pipeline.test.ts` checks that no command loads it at the top. The table of the 86 files is `.plan/reports/P6-cli-test-inputs.md`.
- Acceptance:
  - moved files and controls, each alone, at `bcff8eaa5` (before the rebase; no source of a package and no CLI or DRT file changed in the rebase): 40 files, every exit 0. It includes the real Lean oracles and the corpus digest of `verify.test.ts`. Test counts per file equal `main`'s, plus one new test in `pipeline`; no `expect` changed in a moved file
  - the front end against the recording for the 26 programs: 26 same (modules, outcomes, findings, reliances, and the translator's Lean and oracle); only the absolute `tsconfig` path and the hash over it differ, and no test reads them
  - `node scripts/record-tsir.mjs --check` exit 0: 387 recordings are what the front end gives
  - `node scripts/run-check.mjs --step` with the 17 static steps of §9.2 → exit 3, its pass
  - `npx vitest run --maxWorkers=4` on 15 files (both guards' tests, `vitest-projects`, `recorded-tsir-fresh`, `test-tree-purity`, `check-extract-callers`, `pipeline`, 9 moved files) after the last code change → exit 0, 192 tests
  - `npx vitest run --maxWorkers=4` on 25 files (every `*guard*` test, recorder, project and order tests, `extract-internal-error`, `project-outside-root`) → exit 1, 3 of 562 failed: one real failure, fixed (see Deviations 5), and two time limits (see Flakes)
  - `node scripts/check-plan.mjs --touches-diff T-P6-370` exit 0
  - `pnpm check`: deferred to the sentinel (§9.2)
- Tree: 808f9247eeb65c8c179ef17661af015b5fe6fe07 without this entry; base df76be45d
- Baseline-only: no
- Probes: 12 hand mutations, 12 killed, 0 survivors. The door loads at the top (killed by `pipeline` and by the guard); a moved CLI test imports the front end; a moved DRT test takes the door; an entry of `KEEP_FRONT` removed, one too many; the guard forgets the door, counts type imports, counts `await import` in a source, does not count it in a test; `pipeline`'s reader forgets `await import`; `analyze` ignores the extraction it is given (killed only by a run of the whole file, whose list of recordings is then unused; with `-t` it survives, since the answer is the same)
- Regenerated artifacts: unchanged. The recording of `optional-list-of-unknown` was stale on `main` (T-P6-218 and T-P6-367 merged together); T-P6-366 and T-P6-369 merged the same bytes first
- Flakes: `core-name-guard` "each `_root_.` name" and `vitest-projects` "(b)+(c)" passed 30 s at load 77; each passed alone. In the "before" measurement of `main`, one `analyze` test passed its limit of 30 s; it passed in the "after"
- Evidence: `.plan/reports/P6-cli-test-inputs.md`
- Deviations:
  1. The prompt spoke of a reviewer's requests and an existing worktree. There was neither: the task was `todo` with an empty log, and was worked as a new claim.
  2. The two helper files first named in `touches` were not needed (plan commit ba8e95467); `commands/analyze.ts` and two `analyze` test files were added when the measurement was read (44d9f89b9).
  3. `reliance-id-collision` is held by T-P6-293 and stays; T-P6-397 has it, and now depends on this task.
  4. "After" was measured with `GOGC=100`, so that T-P6-389 is not counted as a gain of this task.
  5. The guard's sample text named `../src/report.ts`, which exists at the root and starts processes, so `vitest-projects` (d) took the guard for a spawning test. The sample has another name now.
- Open: the gain is in what a change of the front end makes run again. The seconds of a full run hardly change: 53 starts of the checker less, about 16 s elapsed of 2,899 processor seconds; the rest is Lean and Node.
- Next: a reviewer may start with `KEEP_FRONT` and the "stays" reasons of the table

### 2026-12-27T00:05Z · wf198-rev-T-P6-370 · review → done
- Verdict: **approved**, merged under PROTOCOL §9.2 (no full check before the merge). Rebased onto `main` without a conflict; the commands below ran on the tree rebased on a4232e13c. `main` then moved by plan commits only, so nothing but the plan check and the two tests of the last line ran again.
- Added by the reviewer: the guard did not see the CLI's door when a test reaches it through a helper of the tests (`test/support/*.ts`); it judged the test file's own text only. The door now counts as the front end in every file of the test tree, with a row for it. Mutants: the replacement removed, the pattern of the door broken, and `support/verify-run.ts` importing the door: all three killed.
- Acceptance: the table has the 86 files that exist, with "before" for each and "after" for the 40 measured again. The seconds themselves were not measured again by the reviewer. In the 28 moved files the number of `expect` and of `it` equals `main`'s (`pipeline` has one more); the files that start a command on a project keep it.
- Runs:
  - `heavy.mjs --kind suite -- npx vitest run packages/cli` exit 0 (54 files, 1045 tests, the corpus digest among them); `packages/drt` exit 0 (32, 573); `packages/translate` exit 0 (342, 4786)
  - `node scripts/record-tsir.mjs --check` exit 0: 400 recordings are what the front end gives
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff`, and `--check` of the goldens, the corpus and the loop examples: exit 0
  - `run-check.mjs --step` with the 17 static steps: exit 3, its pass
  - every `*guard*` test, the eight named files of the wave and `check-extract-callers`: exit 0 (24 files, 597 tests)
- Probes: loading `verify`, `drt`, `report`, `analyze`, `target`, `drt-corpus` or the door itself in a fresh Node loads no file of the front end (`commands/extract.ts` loads `write.ts` alone).
- Mutations: 13 run, 13 killed. Besides the three above: the front end re-exported at the top of the door; `verify` importing the front end statically, by a destructured and by a plain `await import`; the mapping of `ProjectErrors`; the schema domains dropped (the tests of `extract` and `pipeline` let it live, `gen-tsir-goldens --check` kills it, as before this task); `analyze` ignoring the extraction it is given; its rethrow of `ProjectRefused`; a fixture edited without a new recording; an entry taken off a list of recordings.
- Deviations 1 to 5 of the implementer: accepted. T-P6-397 on `main` depends on this task and lists `reliance-id-collision`.
- Baseline-only: no failure at all. Full check: deferred to the sentinel.
- After the status: `npx vitest run tests/test-tree-purity.test.ts tests/unsound-programs-open-tasks.test.ts`, exit 0
