---
id: T-TRK-16
title: "The qadi census builds its Lean cache outside ../qadi, so ../qadi is read-only for every census run"
phase: TRK
lane: process
status: done
owner: wf14-impl-T-TRK-16
claimed_at: 2026-11-30T09:42:45Z
size: S
priority: normal
depends_on: [T-PIPE-07, T-P0-64, T-P6-02, T-TRK-14, T-FLOW-19, T-OUT-16, T-CHK-25, T-OUT-21, T-FLOW-25, T-FLOW-24, T-FLOW-28, T-BLT-35]
human_gate: null
touches:
  - "scripts/tsl-census.mjs"
  - "tests/tsl-census-readonly.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T17]
fulfils: []
relates: [T-SRC-04, T-TRK-08, T-P0-13, T-TRK-29]
---

# T-TRK-16 — The census does not write inside ../qadi

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-BLT-03 reviewer's report, item (6) (`[claude-filer19]`).
>
> **Checked first, per §6.5:** T-SRC-04 (and T-BLT-05, T-CHK-06, T-FLOW-11) only REGENERATE `.reports/tsl/census/qadi.json` by running the script; none edits `scripts/tsl-census.mjs`. Open tasks that do edit the script: T-PIPE-07, T-P0-64, T-P6-02 (listed in `depends_on`, V8). `vitest.config.ts` (`SPAWNING_TESTS`) is shared with T-TRK-14 (listed). T-SRC-04 is not blocked and needs no edge; it benefits.

## Goal
`node scripts/tsl-census.mjs` (and the timing-only `measureQadi` used by `bench-front.mjs`, and `--worker` mode) never creates, modifies or deletes any file under the qadi checkout (`../qadi` or `QADI_SRC`). The per-file tsconfigs it writes to `node_modules/.cache/tsl-census` inside qadi (`scripts/tsl-census.mjs` around :95) are written under the repository's `.tmp/` (or an `os.tmpdir()` `mkdtemp`, removed in `finally`), with absolute `extends`/`files` pointing back at the read-only qadi tree.

## Why
The repository rule is that `../qadi` is read-only (the owner decided not to touch it, FINDINGS T3). The census contradicts it: every agent and reviewer who ran it created `../qadi/node_modules/.cache/tsl-census`. Nothing proves the rule, so it erodes silently.

## Findings addressed
- T17.

## Decision
- D-01 (the programme leaves `../qadi` untouched; scripts write only to the repo `.tmp/` or the OS temp dir).

## Read first
`scripts/tsl-census.mjs` (:79-130 `measureQadi`/cache dir, the `--worker` branch, the main run), `scripts/bench-front.mjs`, `vitest.config.ts` (`SPAWNING_TESTS`).

## Deliverables
- `scripts/tsl-census.mjs`: the cache/tsconfig directory is a `mkdtemp` under `.tmp/` (or `os.tmpdir()`), cleaned in `finally` and by an owner-file sweep for killed runs; the `--worker` invocation receives the path; the canonical JSON output is byte-identical to before (the census must still reproduce `qadi.json`).
- `tests/tsl-census-readonly.test.ts` (added to `SPAWNING_TESTS`): builds a fixture copy standing in for qadi (a tiny `packages/core/src` plus `tsconfig.base.json` and a `node_modules` stub, via `QADI_SRC`), records a hash of every file and the mtime of every file and directory under it, runs the census on it, and asserts the tree (names, contents, mtimes) is unchanged. A second case runs the census with the fixture marked read-only (chmod a-w on directories) and it still succeeds.
- Mutation proof: point the cache directory back at `<qadiRoot>/node_modules/.cache/tsl-census`; the test fails.

## Tests replaced (deleted / moved)
- **New at the interface:** as in Deliverables.
- **Deleted:** none.
- **Kept unchanged (regression guards):** every existing test of the touched files passes untouched.

## Acceptance criteria
- [x] `pnpm vitest run tests/tsl-census-readonly.test.ts` passes; the mutation fails it
- [x] `node scripts/tsl-census.mjs` on the real `../qadi`: `.reports/tsl/census/qadi.json` `cmp` identical to before, and `find ../qadi -newer <timestamp file> -not -path '*/.git/*'` is empty
- [x] `rg -n "node_modules.*tsl-census" scripts/` → no match inside the qadi root
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs --check-trackers` exits 0 on `main` after the merge

- **Who refreshes `qadi.json`, and when: moved to T-TRK-29 (amended 2026-10-07, `[claude-gapfiller]`).** The staleness described in the bullet this replaces (the committed `qadi.json` was produced at qadi c75220e while `../qadi` has moved on, and the live tree carries another session's uncommitted edits) is not fixed by recording the `HEAD` and warning on a mismatch: the census would still read a dirty working tree, so two runs differ and check-step 14-determinism flakes. T-TRK-29 (`depends_on` this task) makes the census read a pinned qadi commit exported with `git archive` into a scratch directory, records the pin (sha and tree) in the output, and states who refreshes `qadi.json` and when. This task keeps its own scope (the cache location, the read-only fixture test) and adds no warning, no `HEAD` recording and no refresh rule.

## Out of scope
- Regenerating `qadi.json` (the owning BLT/SRC tasks do). Any change to what the census measures.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T11:55Z · wf14-impl-T-TRK-16 · in-progress → review
- Did: `scripts/tsl-census.mjs`: every per-file tsconfig is written in a run directory `mkdtemp(os.tmpdir()/tsl-census-run-)` that holds an `owner.pid` file and is removed in `finally` (main census and `measureQadiTimings`); each run first sweeps the `tsl-census-run-*` directories whose owner process is gone (a directory with no owner file yet is kept for 60 s). The run directory holds an overlay root `<run>/root` (one symlink per top-level entry of the qadi root, plus a real `.tsl-census/` for the tsconfigs); the `--worker` children receive the tsconfig path and the overlay as their root. The `--translate` cache moved from `<qadi>/node_modules/.cache/tsl-census/e2e` to the repository's gitignored `.tmp/tsl-census-e2e`. New `--out <file>` for the front census (default unchanged). `tests/tsl-census-readonly.test.ts` (in `SPAWNING_TESTS`): 4 cases on a fixture qadi (tiny `packages/core/src` with two modules, `tsconfig.base.json`, `packages/core/tsconfig.src.json`, a `node_modules` stub, via `QADI_SRC`): tree (names, sha256, mtimes of files and dirs) unchanged after a census; the same with every directory `chmod 555`; `measureQadiTimings` (imported as bench-front does) on the read-only tree; the owner-file sweep (dead owner swept, live owner and fresh ownerless kept). Every case also checks that the run left no run directory and that the workers really extracted (Arith 1/1, Twice 1 declared).
- Acceptance:
  - `pnpm vitest run tests/tsl-census-readonly.test.ts` → exit 0, 4 passed. Mutation from the task (run directory = `<qadiRoot>/node_modules/.cache/tsl-census/<mkdtemp>`): exit 1, 4 failed.
  - `node scripts/tsl-census.mjs` on the real `../qadi` (a3ac039a; `touch .tmp/stamp4` first) → exit 0; `cmp .reports/tsl/census/qadi.json <before>` identical (and `git status` clean: equal to the committed file too), where `<before>` = main's script run on a reflink copy of `../qadi` (so the baseline wrote nothing in `../qadi`); `find ../qadi -newer .tmp/stamp4 -not -path '*/.git/*'` → empty. Same result on two earlier runs of the branch script.
  - `rg -n "node_modules.*tsl-census" scripts/` → exit 1, no match.
  - `pnpm check` (detached, worktree) → exit 0, `run-check: all steps passed`; vitest 12076 tests, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests, ratchet OK; check-step 71-census-freshness ok (its replay copies the new script into a scratch repo root: fresh, 47/989).
  - `node scripts/check-plan.mjs --check-trackers` → exit 0 on `main` after the claim commit 3ec0c3a7; the post-merge run is the reviewer's merge snippet.
  - Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (`front hygiene: ok`); `node scripts/check-plan.mjs` exit 0 (547 tasks valid, 2 warnings: both trackers stale on the branch, by design); `pnpm vitest run tests/tsl-census-readonly.test.ts tests/vitest-projects.test.ts tests/test-tree-purity.test.ts tests/census-generality.test.ts` exit 0, 66 passed; `pnpm vitest run tests/tsl-census-e2e.test.ts` exit 0, 5 passed. No generator output changes (qadi.json byte-identical).
  - `git diff --stat main...HEAD`: `scripts/tsl-census.mjs`, `tests/tsl-census-readonly.test.ts`, `vitest.config.ts`, this task file; no tracker.
- Tree: see the commit of this entry; base main 0f01735c.
- Baseline-only: yes (full run 2026-11-30, load 20-100 during the run).
- Probes: mutations 4 run, 4 killed: (1) run directory back under `<qadiRoot>/node_modules/.cache/tsl-census` → 4/4 fail; (2) only `mkdirSync(<qadiRoot>/node_modules/.cache/tsl-census)` added → 3 fail (tree diff shows the new dirs; read-only case EACCES); (3) no `finally` removal → 3 fail; (4) no sweep → the sweep case fails. Also killed: no grace for ownerless dirs, no live-owner check (sweep case fails). Red before the change: 3/3 cases failed on main's script.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Evidence: `.reports/tsl/census/qadi.json` unchanged.
- Deviations:
  1. The tsconfigs are not plain files with absolute `extends`/`files` in a temp dir: the front end opens only a tsconfig under its repository root (`packages/front/src/project.ts`: "Project source outside the repository root", zero outcomes; probed: 0 declarations), and the declaration ids are relative to that root. The run directory therefore holds a symlink overlay of the qadi root and the workers take it as root; `extends`/`files` are absolute paths through those symlinks. Ids, spans and the canonical JSON are unchanged (byte-identical cmp above). Goal and D-01 kept.
  2. The run directory is under `os.tmpdir()` (the task's alternative), not `.tmp/`: `tests/test-tree-purity.test.ts` "no script ... creates a scratch directory outside the OS temp root" rejects a `mkdtemp` not under `tmpdir()`. In a worktree `TMPDIR=$PWD/.tmp`, so it lands in `.tmp/` there anyway.
  3. `--translate` (same script, same Goal, and the `rg` acceptance) also moved: its persistent Lake cache is now `.tmp/tsl-census-e2e` in the repository (a cache, so kept between runs, not removed). A full `--translate` run on qadi was not done (a cold Lean build of the qadi core); `tests/tsl-census-e2e.test.ts` passes (it passes its own `cacheDir`).
  4. New `--out <file>` so the fixture test never writes the tracked `qadi.json` (the first red run did, restored with `git checkout`).
  5. The main loop is re-indented inside `try { … } finally`, which inflates the diff of `scripts/tsl-census.mjs`.
- Open: (a) `scripts/check-steps/71-census-freshness.mjs` comment (steps 1) still says the census writes its cache under the export's `node_modules/.cache`; now stale, harmless, not in touches. (b) Pre-existing, not fixed: `bench-front.mjs --qadi` imports `tsl-census.mjs`, whose top-level code runs the whole front census (writing `qadi.json`) as an import side effect, and `tsl-census.mjs --bench` imports a `runFrontBench` that `bench-front.mjs` does not export. (c) During the first real run `../qadi/.git`'s own mtime moved (an entry created and removed at the top of `.git`, index unchanged); the same census on a reflink copy changed nothing including `.git`, and two later real runs left `../qadi` (outside `.git/*`) untouched: another process on `../qadi` (it has another session's uncommitted `.planning` edits). `../qadi/node_modules/.cache/tsl-census` left by earlier runs is not removed (read-only rule).
- Next: reviewer: rerun the fixture test, the real-qadi cmp/find, and the mutation (1).

### 2026-11-30T12:25Z · wf14-rev-T-TRK-16 · review → done
- Verdict: approved. Diff (`git diff --stat main...HEAD`): `scripts/tsl-census.mjs`, `tests/tsl-census-readonly.test.ts`, `vitest.config.ts`, this task file; all in touches; tracker diff on the branch empty. Out of scope respected (qadi.json not regenerated, nothing the census measures changed).
- Acceptance (re-run by the reviewer, worktree, TMPDIR=.tmp):
  - `pnpm vitest run tests/tsl-census-readonly.test.ts` → exit 0, 4 passed. Task mutation (run dir = mkdtemp under `<qadiRoot>/node_modules/.cache/tsl-census`, my own patch) → exit 1, 3 failed (the sweep case is independent of the location).
  - `touch .tmp/rev-stamp; node --experimental-strip-types scripts/tsl-census.mjs` on the real `../qadi` (a3ac039a) → exit 0 in 72 s; `git status` clean afterwards (qadi.json byte-identical to the committed file); `find ../qadi -newer .tmp/rev-stamp -not -path '*/.git/*'` → empty; no `tsl-census-run-*` left in `.tmp`.
  - `rg -n "node_modules.*tsl-census" scripts/` → exit 1, no match.
  - Full `pnpm check` once on the tree rebased onto main 8588c7c3 (detached, worktree) → exit 0, `run-check: all steps passed`; vitest 12088 tests, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests, ratchet OK; check-step 71-census-freshness ok (74 s). Load 20-45.
  - `node scripts/check-plan.mjs --check-trackers` on main after the merge: in the merge snippet.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` exit 0 (2 warnings: trackers stale on the branch, by design); `pnpm vitest run tests/tsl-census-readonly.test.ts tests/vitest-projects.test.ts tests/test-tree-purity.test.ts tests/census-generality.test.ts tests/tsl-census-e2e.test.ts` → 5 files, 71 passed.
- Mutations (reviewer's own, 10 run): killed 8: (m1) run dir under qadi's node_modules/.cache → 3 fail; (m2) tsconfig `files` through the real qadi path instead of the overlay → 2 fail (0 declarations); (m3) `processAlive` always false → sweep case fails; (m4) no ownerless grace → sweep case fails; (m5) no `removeRun` in `measureQadiTimings` → timings case fails; (m6) `--out` ignored → 2 fail; (m9) create and delete a file in qadi's `node_modules` (only a directory mtime changes) → case 1 fails; test mutation (t1) dropping directory mtimes from `treeState` lets m9 survive, so the mtime record is load-bearing. Survivors 2, accepted: (m7) `measureQadiTimings` passing the qadi root instead of the overlay to its workers: the workers refuse the out-of-root project yet exit 0, and `measureQadiTimings` counts any exit-0 worker as `ok` (pre-existing: its result has no extraction count, so its interface cannot show it; making it count extraction would change what it measures, out of scope). The handoff's "every case checks the workers really extracted" holds for cases 1, 2 and 4 only. (m8) `--translate` cache back under qadi's `node_modules/.cache`: no test runs `--translate` on a qadi root (tests/tsl-census-e2e passes its own `cacheDir`); the `rg` acceptance is the guard.
- Deviations judged: (1) symlink overlay as the workers' root: required by the front end's out-of-root refusal (m2 reproduces the 0-declaration result), output byte-identical on the real qadi; accepted. (2) `os.tmpdir()`: the task's stated alternative; accepted. (3) `--translate` cache to `.tmp/tsl-census-e2e` (gitignored, `git check-ignore` confirms): inside the Goal; accepted, untested beyond `rg` (m8). (4) `--out`: needed so the test never writes the tracked artifact; accepted. (5) re-indent: cosmetic.
- Open (c) explained: during my full check, `../qadi/node_modules/.cache/tsl-census/*.json` (11:57-11:58), its `e2e/` and `../qadi/.git` (11:59:30) were rewritten, at the same instants as `../tsl-T-CHK-46/.reports/tsl/census/qadi.json` (11:58:49) and `qadi-e2e.json` (11:59:30): another worktree running main's (pre-T-TRK-16) script, not this branch. Every worktree based on main before this merge still writes there until it rebases.
- main moved after the full run (T-TRK-37 `packages/cli/src/lean/toolchain.ts` + `oracle-build.test.ts`, T-PS-09 spec docs, plan filings; no overlap with this task's package or files). Rebased onto 33733e73 and re-ran: `pnpm typecheck:packages` exit 0; `node scripts/check-plan.mjs` exit 0; `spec/scripts/check-registries`, `check-links`, `check-ccr` exit 0; `pnpm vitest run tests/tsl-census-readonly.test.ts packages/cli/test/oracle-build.test.ts packages/cli/test/lean` → 5 files, 157 passed.
- Regenerated artifacts: none listed, none changed (R4: nothing to regenerate).
- Baseline-only: yes.
