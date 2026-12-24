---
id: T-P6-125
title: "A slow check-step's green result is reused in another worktree: the hash no longer holds the worktree's path"
phase: P6
lane: process
status: done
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
- [x] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5)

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

### 2026-12-24T12:27Z · wf140-rev-T-P6-125 · review → in-progress (changes requested)
- Verdict: the implementation is right in every probe. Its tests do not hold four parts of it: four mutants that give one hash to two different launchers survive, against the acceptance line "Hand-applied mutants of the replacement, each killed" and the pitfall "A hash that leaves out too much hides a failure".
- [x] Add rows to `OTHER_LAUNCHERS` in `tests/step-record.test.ts` that kill these mutants of `launcherContent` (each: `npx vitest run tests/step-record.test.ts` → 124 passed with the mutant applied):
  - the end of a path is dropped: `entry.slice(own.length).split("/node_modules/")[0]`. The present row changes only `typescript@7`, so a change further on in the path is not tested.
  - the order of the paths is dropped: `.map(relocated).sort().join(":")`. Node takes the first match, so the order counts.
  - a repeated path is dropped: `[...new Set(entries.split(":").map(relocated))]`
  - the fixed text is empty: `` `/${entry.slice(own.length)}` ``. A launcher into `/node_modules/…` then gets the hash of the own one.
  - These rows kill all four (tried in a scratch worktree: 128 passed without a mutant, 1 failed with each):
    ```ts
    "changed at the end of a path": (at) => launched(at, { edit: (text) => text.replaceAll("typescript/node_modules:", "typescript/node_modules2:") }),
    "with its paths in another order": (at) => launched(at, { edit: (text) => text.replaceAll(/NODE_PATH="([^:"]+):([^:"]+)/g, 'NODE_PATH="$2:$1') }),
    "with a path twice": (at) => launched(at, { edit: (text) => text.replaceAll(/NODE_PATH="([^:"]+)/g, 'NODE_PATH="$1:$1') }),
    "with its paths at the top of the file system": (at) => launched(at, { leads: "" }),
    ```
- Checked, at bfc176321:
  - `npx vitest run tests/step-record.test.ts` → exit 0, 124 passed
  - `stepHash` of the five steps and of 51, in this worktree and in a new one with its own `pnpm install`: equal, with the values of the entry above, and each finds its record from the second. With the launcher of the first copied into the second, the five hashes change and no record answers.
  - ten changed forms of the real `packages/front/node_modules/.bin/tsc` (order, end of a path, path twice, path dropped, top of the file system, relative, no `$NODE_PATH`, other quote, other variable, comment): none has the hash of the own one
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0; `--touches-diff T-P6-125` → exit 0; no tracker in the diff; `git merge-tree` with `main` 8a7bfc3f6 → clean
- Mutants: 21 applied, 7 killed; the 4 survivors above, and a fifth of the first kind (each path cut to 40 characters; not rerun with the new rows). The other 9 need no test: paths reversed, the text before or after the paths dropped, and a no-op edit of the pattern lose nothing between launchers of pnpm's form; the root not resolved is the same for the absolute roots the callers pass; a wrong root for an `optional` file, the two line anchors and a looser `.bin` pattern were not shown to give two launchers one hash.
- Deviation 1 (the implementer's full check): right, §7 exception (a).
- Not run: the full check (§9 step 5, solo: the diff is in `scripts/**`), because the outcome is not an approval. The branch is not rebased.
- Next: the change is in one test file, so no second full check by the implementer is needed (§7: a second one only confirms the fix of a failure).

### 2026-12-24T12:36Z · wf140-impl-T-P6-125 · in-progress → review
- Did: the reviewer's four rows are in `OTHER_LAUNCHERS` in `tests/step-record.test.ts` (dc29b958b), as given. `scripts/lib/step-record.mjs` is unchanged since 4e90a008e. This closes the one open finding of the entry above.
- Acceptance:
  - `npx vitest run tests/step-record.test.ts` → exit 0, 128 passed
  - The mutants of `launcherContent`, each applied by hand, the whole file run, then restored. Each run exits 1, and each killing test is a row "but not to a launcher …":
    - the end of a path is dropped → "changed at the end of a path"
    - each path is cut to 40 characters (the reviewer's fifth survivor) → "changed at the end of a path" and "with its paths in another order"
    - the order of the paths is dropped → "with its paths in another order"
    - a repeated path is dropped → "with a path twice"
    - the fixed text is empty → "with its paths at the top of the file system"
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0
  - `node scripts/check-plan.mjs` → exit 0; `--touches-diff T-P6-125` → exit 0, 3 paths, all inside
  - `npx vitest run tests/vitest-projects.test.ts` → exit 0, 7 passed
  - `git merge-tree --write-tree --name-only main HEAD` with `main` d7a050432 → exit 0, no conflict
  - `TSL_CHECK_PROFILE=ci pnpm check`: deferred to §9 step 5
- Tree: 9c50dc5671ada7116ac586ca1e0bbf109da98bc9 (before this entry); not rebased.
- Baseline-only: not measured on this tree (no full check since the entry of 11:57Z)
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this entry; commit dc29b958b
- Deviations: no second full check: the change adds four rows to one test file, and the reviewer said that none is needed. The 19 mutants of the first entry were not run again: the code they change is the same, and no test was removed.
- Open: none
- Next: review; the full check is solo (the diff is in `scripts/**`).

### 2026-12-24T13:44Z · wf140-rev-T-P6-125 · review → done (approved)
- Verdict: approved. train: solo (§7 exception (a): the diff is in `scripts/**`). The finding of 12:27Z is closed.
- Full check, once, on the final tree 4349f11d844160e704522210613e68cc8c7f5a86 (rebased onto `main` 5b2039585, which has not moved since): `node scripts/heavy.mjs --kind full -- env TSL_CHECK_PROFILE=ci pnpm check` → **exit 0**, "passed with load flakes"; vitest 18631 passed, 4 failed: the 3 known `evaluate-decision.differential` tests and one load flake. A first start on the older `main` f7d8b01fe was stopped by me in its first steps, because a train merged.
  ```text
  LOAD-FLAKES: 1 file(s) failed and were re-run alone, once; 1 load flake(s) (1-minute loads, guard 24)
    packages/drt/test/tsrunner.test.ts: LOAD FLAKE
      failed at load 38.8: packages/drt/test/tsrunner.test.ts > openTsRunner: a fault that belongs to no call (D-06 A1, C06.8) > [count, leaky, count, count] gives the real results in 200 of 200 runs (per-call), and one fault naming the rejection per run
      alone at load 20.1: passed, 131 test(s)
  ```
- Baseline-only: yes, apart from that load flake
- Acceptance:
  - `npx vitest run tests/step-record.test.ts` → exit 0, 128 passed; with `tests/vitest-projects.test.ts` after a rebase → exit 0, 135 passed
  - `stepHash` in this worktree and in a new one with its own `pnpm install` (its launchers differ, `cmp`), both at 25e2aa3f3, equal in both:
    - 71-census-freshness `43256dce834436c7efd6dd35d9346bdf7a33aff89fded65779ff53fd564f9717`
    - 80-drt-pr `dc6299c408492ca4439c8d4210dc674d992a7dae36b0fb44b2e0b852b616a18c`
    - 81-lean-scenarios `ef5132c498f6b94468c355385d68fc14505161374ded13a250466f45134bd1cd`
    - 88-census-generality-fresh `7737c4566e0c155c309f100dbfb005c5c8c97b7b35d9f0cfbcfb8a344250f223`
    - 90-report-claims `366d6877ca11ae71c9217306a0b4feb2c8bf2acc414e4fe3efa5bd38d83e2b29`
  - Reuse: `openRecord` in the second worktree finds the records of the first for all five. For 80, 81, 88 and 90 they are those of the full check. The record of 71 was gone, because I had interrupted a run of 71 in the second worktree, and a run that is not green drops the record (shown by repeating it); `--step 71-census-freshness` in the first → exit 0, and the second finds that record. A whole run of 71 in the second → exit 0 at the same hash. No second full check was started for the printed `REUSED` lines: `--step` always runs.
  - With the first worktree's `packages/front/node_modules/.bin/tsc` copied into the second, the five hashes change and no record answers.
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `--touches-diff T-P6-125` → exit 0 each; no tracker in the diff
- Mutants of `launcherContent` and its call: 15 applied, 14 killed, among them the four survivors of 12:27Z and the cut to 40 characters, each by its new row. New ones: last path dropped, only the last name of a path kept, paths that lead elsewhere dropped, the whole entry replaced by the fixed text, every file treated as a launcher. Survivor: the path below the root in lower case. Accepted: it takes no part of the path away, and no edit of this code leads there by a slip.
- Deviations of the implementer: both right (no second full check for four test rows; the first 19 mutants not repeated on unchanged code).
- Regenerated artifacts: none listed, none changed
- Open: none
