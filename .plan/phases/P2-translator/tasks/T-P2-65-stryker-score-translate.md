---
id: T-P2-65
title: "First file of the translate Stryker raise: type-decls.ts ≥ 80 and the package measurement"
phase: P2
lane: translate
status: done
owner: wf30-impl-T-P2-65
claimed_at: 2026-12-01T10:30:13Z
size: S
priority: normal
depends_on: [T-P2-16]
human_gate: null
touches:
  - "packages/translate/test/mutation-*.test.ts"
  - "packages/translate/test/fixtures/mutation-*/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-65 — @ts-lean/translate reaches a Stryker mutation score ≥ 80

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Found by:** T-P2-16 (wf19-impl-T-P2-16, 2026-12-01). **Owner decision (2026-12-01):** T-P2-16 lands the gate mechanics now; its acceptance "scores ≥ 80 for the three packages" moves to T-P2-65 (@ts-lean/translate), T-P2-63 (tsir), T-P2-64 (front) and T-P2-65 (translate). The 80 threshold stays, and nothing is excluded from Stryker's `mutate` set.
> **Re-scoped (owner decision 2026-12-01, "Skip-Lean switch, then split"):** the package-wide ≥ 80 moves to T-P2-69; the Lean-skip switch is T-P2-68; the per-area tasks are filed from T-P2-68's measurement.

## Goal

Land the measurement and the first file: `packages/translate/test/mutation-type-decls.test.ts` brings `packages/translate/src/type-decls.ts` to ≥ 80 in a narrowed run. The package score is T-P2-69's.

## Instructions

1. Keep the branch's measurement and `mutation-type-decls.test.ts` (17 in-process tests).
2. Run `npx vitest run packages/translate` (the whole package, §7 pre-review gate) and record it.
3. Move to review.

## Acceptance criteria

- [x] `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/type-decls.ts TSL_STRYKER_BREAK=0 npx stryker run stryker.config.mjs` → `type-decls.ts` ≥ 80 (cite the score)
- [x] `npx vitest run packages/translate` green
- [x] `git diff main...HEAD -- 'stryker.config.*'` is empty
- [x] the partial package measurement (per-file table) is in the handoff
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- The package-wide ≥ 80 (T-P2-69), the Lean-skip switch (T-P2-68), the other files (per-area tasks).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- Filed on the owner decision that unblocks T-P2-16 (land the mechanics; the ≥ 80 acceptance moves here, per package).

### 2026-12-01T12:10Z · wf29-impl-T-P2-65 · in-progress → blocked
- Did (Instruction 1, measurement; Instruction 2, first file):
  - Full package run started (`TSL_STRYKER_PACKAGE=translate TSL_STRYKER_INCREMENTAL=1 npx stryker run stryker.config.mjs`, concurrency 4, load 12-26): dry run 408 tests in 53 s, 13,612 mutants. Stryker warns "6504 static mutants (48% of total) … estimated to take 99% of the time": these are mutants covered by nearly every test, so each runs about the whole suite (about 50 s). After 16 min, 7,165 mutants were done and the ETA was **about 19 h** for the rest. I stopped the run (SIGTERM). Stryker wrote the partial results to `incremental.json` on exit; a copy is kept at `.tmp/p2-65/incremental-partial-run1.json` in this worktree (gitignored), with the log `.tmp/p2-65/stryker-full1.log`. `--ignoreStatic` (a CLI flag, measurement only) ignores only 570 mutants and still estimated about 12 h; stopped too.
  - Partial results (7,165 of 13,612): Killed 3,090, Timeout 7, Survived 1,278, **NoCoverage 2,790**, untested 6,447. Worst files (survived + no-coverage): `model-run.ts` 447+674 (killed 1,524), `expr.ts` 167+781 (262), `funs.ts` 94+303 (24), `stmt.ts` 118+174 (353), `convert.ts` 42+200 (304), `backward-mode.ts` 49+154 (39), `facade.ts` 25+81 (17), `print.ts` 31+69 (38), `program.ts` 48+59 (33), `sourcemap.ts` 77+18 (174), `type-decls.ts` 3+85 (1), `codec.ts` 15+60 (48), `externals.ts` 48+4 (71), `names.ts` 32+22 (17).
  - New `packages/translate/test/mutation-type-decls.test.ts` (17 tests, in-process, not spawning; `tests/vitest-projects.test.ts` → 7 passed): alias-only recursion through every container is refused with TSL-E503 plus the outcome's code, detail and line; non-recursive and chained aliases; alias expansion inside every container kind on a record cycle; Option wrapping of optional fields; mutual record blocks. Narrowed run `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/type-decls.ts TSL_STRYKER_BREAK=0 npx stryker run stryker.config.mjs` → `type-decls.ts` **81.45 %** (killed 224, survived 39, no-coverage 12; 3 min 27 s; report copy `.tmp/p2-65/type-decls-mutation.json`). It was about 1 % before (1 killed, 85 no-coverage in the partial run).
- **Blocker (§10, the plan is wrong about size and approach):**
  1. **Bound.** Even if every one of the 6,447 untested mutants were killed, the score would be at most (3,097 + 6,447) / 13,612 = **70.1 %**. Reaching 80 % needs at least about 1,350 more kills among the 4,068 known undetected mutants (2,790 no-coverage), and in practice several thousand once the untested survivors are counted. That is weeks of test writing, not size L (3-5 days).
  2. **Root cause of the no-coverage.** About 70 translate test files are in `SPAWNING_TESTS` (they compile the output with Lean via `test/support/lean-probe.ts`), so `stryker.config.vitest.mjs` leaves them out entirely, although most of them also assert the translated text in-process (e.g. `alias-groups.test.ts` covers exactly what `type-decls.ts` lacked). Writing in-process duplicates of those assertions in `mutation-*.test.ts`, the only way inside this task's touches, layers tests rather than reusing them.
  3. **Run cost.** One full package run is about 20 h at concurrency 4 on this machine, so Instruction 4 ("finish with one full run") and acceptance 1 cost a day of 4 cores per attempt.
- Proposed correction (owner/orchestrator decision; each one touches files outside this task, and acceptance 3 forbids `stryker.config.*` changes):
  - (a) Let the mutation run include the SPAWNING translate tests with the Lean probe skipped (e.g. an env switch in `test/support/lean-probe.ts` that `stryker.config.vitest.mjs` sets, so the probe's `it` is skipped and the text assertions still run). One task, `stryker.config.vitest.mjs` + `lean-probe.ts` touches; it probably recovers most of the 2,790 no-coverage mutants without new tests. Then re-measure.
  - (b) Split the rest per area, worst first (model-run, expr, funs, stmt, convert, backward-mode, facade/print/program, sourcemap/codec/externals/names), each of size M with a narrowed-run acceptance (`TSL_STRYKER_MUTATE=<files>` ≥ 80), and keep a single full run (TSL_STRYKER_INCREMENTAL=1, reusing results) for the closing task.
  - (c) Decide whether 6,504 near-whole-suite mutants should run at a higher `TSL_STRYKER_CONCURRENCY` in the closing run (a machine-time decision, §14).
  - Unblocking condition: the orchestrator or owner picks (a)/(b)/(c) and re-scopes this task, or files the split. This branch's test file stands either way and can be merged as is.
- Acceptance:
  - [ ] Stryker ≥ 80: NOT MET (see the blocker; package not fully measured; `type-decls.ts` alone 81.45 %).
  - [x] `npx vitest run packages/translate/test/mutation-type-decls.test.ts` → 17 passed (full `npx vitest run packages/translate`: not run, the task is not going to review).
  - [x] `git diff main...HEAD -- 'stryker.config.*'` → empty.
  - [ ] `pnpm check` exits 0: deferred to §9 step 5.
- Gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (585 valid, warnings only: stale trackers on the branch, other tasks' overlaps). `git diff --stat main...HEAD`: task file + `packages/translate/test/mutation-type-decls.test.ts` (inside touches). No tracker edits on the branch.
- Implementer mutations: the task adds tests only; the narrowed Stryker run above is the mutation evidence (224 of 275 `type-decls.ts` mutants killed by the new file).

### 2026-12-01 · orchestrator · re-scoped
- Owner decision on the wf29 blocker: "Skip-Lean switch, then split". Re-scoped to the first file (size S): the branch's measurement and `mutation-type-decls.test.ts` land as they are. Filed T-P2-68 (the switch, re-measure) and T-P2-69 (package ≥ 80, closing run); T-P2-EXIT now depends on both.

### 2026-12-01T17:45Z · wf30-impl-T-P2-65 · blocked → review
- Did: rebased onto `main` (22ad9eb5). The only conflict was the task file: took main's re-scoped Goal/Instructions/Acceptance and kept both handoff entries in date order (wf29 entry 12:10Z, orchestrator re-scope 15:09Z). Owner set to wf30-impl-T-P2-65 (same task, new wave). Diff vs main: this task file + `packages/translate/test/mutation-type-decls.test.ts` (inside touches; unchanged by the rebase).
- Per-file partial table (run 1, 7,165 of 13,612 mutants; survived + no-coverage, killed): see the wf29 entry above (`model-run.ts` 447+674 / 1,524; `expr.ts` 167+781 / 262; `funs.ts` 94+303 / 24; `stmt.ts` 118+174 / 353; `convert.ts` 42+200 / 304; `backward-mode.ts` 49+154 / 39; `facade.ts` 25+81 / 17; `print.ts` 31+69 / 38; `program.ts` 48+59 / 33; `sourcemap.ts` 77+18 / 174; `type-decls.ts` 3+85 / 1; `codec.ts` 15+60 / 48; `externals.ts` 48+4 / 71; `names.ts` 32+22 / 17). It stays a partial measurement; the package score is T-P2-69's.
- Acceptance:
  - [x] Narrowed Stryker on `type-decls.ts` → **81.45 %** (killed 224, survived 39, no-coverage 12), cited from the wf29 run. Not re-run: since that run, `main` changed `packages/translate/src/type-decls.ts` only in a comment (T-VAL-08, 5774e2fa, `git diff 022a1f48 main -- packages/translate/src/type-decls.ts` = 3 comment lines), so the mutant set and the code under test are the same.
  - [x] `npx vitest run packages/translate` → exit 0, 103 files, 1396 passed (217.7 s, load 23.5 → 18.1). A first run before refreshing the worktree `.lake` failed only in `oracle.test.ts` (Lake "no such file … Fixpoint.olean": the copied `.lake` predated the Lean library changes on main, and parallel spawning tests raced the rebuild); after `cp -a --reflink=auto <primary>/.lake ./.lake` + `lake build TsLean`, `oracle.test.ts` alone → 14 passed, then the whole-package run above passed (§11.10; load 30-42 at the first failure).
  - [x] `git diff main...HEAD -- 'stryker.config.*'` → empty (0 lines).
  - [x] Per-file table: above and in the wf29 entry.
  - [ ] `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception: no scripts/, package.json, lockfile, lakefile, vitest.config change).
- Gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (589 tasks valid, 1 warning); `npx vitest run tests/vitest-projects.test.ts` → 7 passed (the new file is in-process, not spawning). Check-steps: none applies (the diff adds a test file only: no refusal codes, TSIR, translator output or Lean changes). No tracker edits on the branch.
- Implementer mutations: the task adds tests only; the narrowed Stryker run on `type-decls.ts` is the mutation evidence (224 of 275 mutants killed).
- Open: none. Next: T-P2-68 (Lean-skip switch), T-P2-69 (package ≥ 80).

### 2026-12-01T19:05Z · wf30-rev-T-P2-65 · review (approved (train))
- Diff (§9 step 1): `git diff --stat main...HEAD` = this task file + `packages/translate/test/mutation-type-decls.test.ts` (inside touches); tracker diff and `stryker.config.*` diff empty. Out of scope respected (no package-wide score, no Lean-skip switch, no other files). Deviations judged: owner change (new wave) fine; "score not re-run" moot, I re-ran it (below) and reproduced the exact figures; "blocked → review" label matches the file's real prior status; no implementer mutations is acceptable for a test-only diff (narrowed Stryker run + my probes below are the evidence).
- Acceptance re-run (§9 step 2, from the branch):
  - `TSL_STRYKER_PACKAGE=translate TSL_STRYKER_MUTATE=packages/translate/src/type-decls.ts TSL_STRYKER_BREAK=0 npx stryker run stryker.config.mjs` → exit 0, `type-decls.ts` **81.45 %** (killed 224, timeout 0, survived 39, no-coverage 12; 4 min 9 s). ≥ 80: met.
  - `npx vitest run packages/translate` → exit 0, 103 files, 1396 passed (on the rebased tree, load 14-18).
  - `git diff main...HEAD -- 'stryker.config.*'` → empty.
  - Per-file partial table: present in the wf29 and wf30 entries.
- Independent mutation probes of `type-decls.ts` against the new file (§9 step 3; each applied alone, reverted after): optional field double-wrapped → killed (optional-field test); `reachesAlias` fn drops result → killed (fn result); `expandAliases` map value not expanded → killed (every-container test); `refused.set` removed → killed (8 container tests); group alias `abbrev` not emitted → killed (2 tests); mutual members not indented → killed (mutual block); tuple reach checks first element only → killed (tuple second element); alias expansion not transitive → killed (chained alias); refusal `mark` offset by 1 → killed (comment line = outcome line). Survivor: single recursive record emitted with `derive=true` → 17 passed; equivalent on every reachable input (a recursive record's fields reach itself, so `shapes.ts derivable()` returns false and no `deriving` line is emitted either way), so the "derives nothing" test asserts the output property, not the flag. 9 of 10 killed.
- Cheap gates (§9 step 4, rebased tree): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (589 tasks valid, 1 warning: stale tracker on the branch, by design); `npx vitest run tests/vitest-projects.test.ts` → 7 passed (the new file is in-process, correctly not in SPAWNING_TESTS).
- §9 step 5: rebased onto `main` b21cbad7 (clean). R4: no regenerated artifact listed or changed. Pre-merge gate = the whole translate suite and cheap gates above, all green. Check-steps: none applies (test-only diff). Not a solo exception (no §7 (a)/(b) path, not an exit task, priority normal).
- `pnpm check` exits 0: for the merge train (§9.1).
- train: ready

### 2026-12-01T21:10Z · wf30-train-3 · review → done (merge train)
- Train wf30-train-3 (§9.1), carrying T-P2-65 then T-P2-68, stacked on main cf4997ac by cherry-pick in a detached worktree (both applied cleanly). R4: neither task lists a regenerated artifact; nothing regenerated.
- full gate: train wf30-train-3, `pnpm check` exit 1 on the stack top d1183e3e, baseline-only: yes. Vitest 4 failed / 12887 passed: the 3 known `evaluate-decision.differential` tests, and `packages/front/test/scale-sweep.test.ts > 10,000 interfaces … within 20 s` (22.2 s under load ~60, a timing load flake in a package neither carried task touches; re-run alone per §11 rule 10 on the same tree: passed, 16.9 s, load 63.72 59.50 51.44). Every other step, including every `scripts/check-steps/*.mjs` module, ok. This ticks the "`pnpm check` exits 0" line.
- main did not move during the gate (cf4997ac).
- Status: done.
