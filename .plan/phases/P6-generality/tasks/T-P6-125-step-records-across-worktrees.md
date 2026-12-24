---
id: T-P6-125
title: "A slow check-step's green result is reused in another worktree: the hash no longer holds the worktree's path"
phase: P6
lane: process
status: review
owner: wf140-impl-T-P6-125
claimed_at: 2026-12-24T10:36Z
size: S
priority: critical-path
depends_on: [T-P6-118]
human_gate: null
touches:
  - "scripts/lib/step-record.mjs"
  - "tests/step-record.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-125 — A slow check-step's green result is reused in another worktree

> **Filed 2026-12-24 by the orchestrator**, from the timed full check of `main` ddcbd4292 after the speed tasks.

## Goal
Steps 71-census-freshness, 80, 81, 88 and 90 are reused in a new worktree with the same content, as `scripts/lib/step-record.mjs` says ("a result recorded in one worktree answers in another").

## Why
- In a new worktree at ddcbd4292 only step 51 was reused. The other five ran (460 s together, load mean 42), although only test files and `vitest.config.ts` had changed since the full check of T-P6-118's second review (tree 8c33db7d0).
- Cause: `TS_LEAN_FILES` holds `node_modules/.bin/tsc` and `packages/*/node_modules` (with `packages/front/node_modules/.bin/tsc`). pnpm writes the absolute path of the worktree into these launchers (`export NODE_PATH="/…/<worktree>/node_modules/…"`). `cmp` shows the two files differ between worktrees; in `packages/*/node_modules` and in the declared `.pnpm` packages `diff -r` shows no other difference. Step 51 declares no `node_modules`, which is why it is reused.
- `stepHash` of step 80 differs between two worktrees whose inputs are otherwise equal.

## Instructions
1. In the hash, replace the worktree's own root by a fixed marker, only in pnpm's launchers (files in a `.bin` directory below `node_modules`). The rest of the file stays hashed. Do not drop the launchers from the inputs: a changed launcher must still make the step run. A launcher that points into **another** worktree must not get the same hash.
2. Mind a root that is a prefix of another path (`tslean` and `tslean-pro`).
3. Check each of the five steps for any other part that differs between two worktrees (tools, values, variables such as TMPDIR), and fix it in the same way or say why it must differ.

## Acceptance criteria
- [x] `npx vitest run tests/step-record.test.ts` → exit 0, with a test of two roots that are equal but for the path in the launcher (same hash), a launcher changed elsewhere (other hash), a launcher that leads into another root (other hash), and a root that is a prefix of another
- [x] For each of the five steps, `stepHash` is equal in two real worktrees at the same commit, with both values in the handoff
- [x] One real reuse across two worktrees is shown: record in the first, `REUSED` in the second
- [x] Hand-applied mutants of the replacement, each killed
- [x] `node scripts/check-plan.mjs` exits 0
- [ ] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5)

## Pitfalls
- A hash that leaves out too much hides a failure. When in doubt, the step runs.

## Out of scope
- New steps that opt in (T-P6-123).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T11:57Z · wf140-impl-T-P6-125 · in-progress → review
- Did: `scripts/lib/step-record.mjs`, `launcherContent`: in a file directly in a `node_modules/.bin`, each entry of an `export NODE_PATH="…"` line that lies below the worktree's own root has that root replaced by a fixed text before the hash. Everything else in the file is hashed as it is, and an entry that leads elsewhere (another worktree, a longer name, a way out through `..`) stays. A launcher that already holds the fixed text gives no hash, so the step runs. Tests in `tests/step-record.test.ts`.
- Acceptance:
  - `npx vitest run tests/step-record.test.ts` → exit 0, 124 passed
  - `stepHash` in `tsl-T-P6-125` and in `tsl-T-P6-125-second` (a real worktree with its own `pnpm install`, both at 5b4127f18; `cmp` says that their `node_modules/.bin/tsc` differ). The two values are equal for every step:
    - 71-census-freshness: `53f17f64644058f32b9dc30510cc65dccdd3c4c650cf82eaa355e6d62bc8ef2c` in both
    - 80-drt-pr: `bb0cc1548dc9b3ed98c81ae91edeef8e0104ce9880bdbda9aaf0813e4ed26a01` in both
    - 81-lean-scenarios: `b13385743336aaf68243f1c5917a602293accaaab07c1b8efc2493627698304d` in both
    - 88-census-generality-fresh: `685a5bb092902a562420531cd7e10541af4e2efbe13ab9e1ec996aa0a32adfe5` in both
    - 90-report-claims: `4a76c92cfe029978b94d16047786492cac10566e9a7e0eda04837c0c2fa41c26` in both
    - (51-lake-tslean-tests, reused before this task too: `5405be351a9b4fef2659e010033ede52c12dea5df4d6db08b2ca292fff678873` in both)
  - Reuse: `TSL_PARTIAL_OK=1 TSL_CHECK_PROFILE=ci node scripts/run-check.mjs --step 51-… 71-… 80-… 81-… 88-… 90-…` in the first → exit 0 (650 s). The full check in the second then printed `REUSED` with the hashes above for all six, for example `REUSED 90-report-claims 4a76c92c… 2026-12-24T11:03:26.171Z`.
  - `node scripts/check-plan.mjs` → exit 0; `--touches-diff T-P6-125` → exit 0
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `npx vitest run tests/vitest-projects.test.ts` → exit 0, 7 passed
  - Full check (§7 exception (a)), at 5b4127f18 in the second worktree: `node scripts/heavy.mjs --kind full -- env TSL_CHECK_PROFILE=ci pnpm check` → **exit 1**: every check-step green or reused; vitest 18522 passed, 4 failed: the 3 known `evaluate-decision.differential` tests and one timing test (see Flakes). The box stays unticked: deferred to §9 step 5.
- Instruction 3, what else could differ between two worktrees:
  - Tools and values: equal, as the hashes show. Step 71 states the paths of qadi relative to the root, so two worktrees that are not siblings differ, and the step runs.
  - Variables: the environment of a live `pnpm check` holds no matching variable with a path of the worktree; TMPDIR is not hashed.
  - Untracked files below a declared directory (the primary checkout has `fixtures/generality/tempo@e80e7f2/tsir/`) do change the hash. They must: the step can read them.
  - The Lake build (`.lake`) is no input. 80, 88 and 90 build with Lake before they read. 81 was probed, because it elaborates on the build: with a TsLean, corpus or untouched-corpus-module source changed after the build, `--step 81-lean-scenarios` is red (exit 1, three probes) and records nothing; after `lake build TsLeanCorpus` the third is green. An old build gave a false red, never a false green. The same happens in a new worktree whose copied `.lake` is old: run step 75 before `--step 81`.
- Tree: f52d83b1d1013b4197c0d97ee9cb1cb03d9c7aeb (before this entry); base 55937fde0. Not rebased; `main` has moved since (T-P6-103, T-P6-104, T-P6-03b).
- Baseline-only: no (one timing test in the full check, passed alone)
- Probes: 19 hand-applied mutants of `launcherContent` and its call, 19 killed. A first round left 5 survivors, because the tests compared launchers within one root only; the tests now compare two roots, and all are killed.
  - no replacement → "answers in another worktree, whose path pnpm wrote…"
  - launcher left out of the hash; rest of the file dropped → "…changed in its command"
  - every file relocated; deeper files → "…deeper in a .bin"
  - `.bin` not below `node_modules` → "…in a .bin that is not below node_modules"; a name that ends with `node_modules` → "…in a .bin below a longer name"
  - only at the top; first line only; first entry only; root as UTF-8; text as UTF-8 → "answers in another worktree…"
  - prefix without its slash → "…whose path begins with this one"
  - no `normalize` → "…leaves the worktree by .."
  - root at any place of an entry → "two launchers that differ in one part…"; root anywhere in the text → "…whose path ends with this one"
  - any absolute path → "…copied from another worktree…"; path below the root dropped → "…changed in a path below the root"
  - fixed text not refused → "…holds the text which stands for the root"
- Regenerated artifacts: unchanged
- Flakes: `packages/front/test/scale-sweep.test.ts` > "20,000 interfaces in one module are extracted within 20 s" failed in the full check on its growth ratio (4.31, bound 4). Load during that run: 46.2 at one reading, not read at the moment of the failure; 4.87 just after the run. Alone → exit 0 at load 4.87 to 6.42.
- Evidence: this entry; commits 4e90a008e and 5b4127f18; log `.tmp/full-check-second.log` in the worktree (not committed)
- Deviations: 1. The assignment left the one full check to the reviewer, while §7 exception (a) gives the implementer one for a diff in `scripts/**`. The protocol wins, so it was run.
- Open: none
- Next: the change of `step-record.mjs` changes every hash, so the first full check after the merge runs all six steps once.
