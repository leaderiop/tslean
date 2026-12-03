---
id: T-P2-103
title: "Stryker vitest-runner per-file coverage-copy fix (upstream or pnpm patch) so that isolate:false is possible, with identical mutant statuses"
phase: P2
lane: process
status: done
owner: wf39-impl-T-P2-103
claimed_at: "2026-12-03T06:43:55Z"
size: M
priority: normal
depends_on: [T-P2-102]
human_gate: null
touches:
  - "patches/**"
  - "package.json"
  - "pnpm-lock.yaml"
  - "stryker.config.mjs"
  - "stryker.config.vitest.mjs"
  - ".reports/tsl/mutation-cost/coverage-copy-fix.md"
  - "tests/stryker-coverage-copy.test.ts"
  - "tests/stryker-lean-skip.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-103 — vitest-runner coverage-copy fix

> **Status:** `done` · **Size:** M · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clause 13. **§7 exception (a):** the diff touches `package.json`, the lockfile and the stryker configs, so this is a solo merge with the implementer's one full check.

## Goal

`@stryker-mutator/vitest-runner` 10.1.1's per-file coverage copy no longer forces vitest isolation, through an upstream fix or, until it lands, a `pnpm patch`, so that `isolate: false` becomes possible, and the mutant statuses stay identical.

## Why

D-15 cuts cost at the root only where the profile justifies it (T-P2-102), and every such change must leave mutant statuses identical at the same commit.

## Read first

- T-P2-102's ranked table (cite the share it measures for per-file coverage copy and isolation; the fix is made whatever the share, and its speed-up is measured against that figure).
- `node_modules/@stryker-mutator/vitest-runner/dist/src/` (coverage collection), `stryker.config.vitest.mjs`.

## Deliverables

- An upstream issue/PR link (no network test), and a `pnpm patch` under `patches/` registered in `package.json` until it lands.
- `stryker.config.vitest.mjs` / `stryker.config.mjs`: `isolate: false` where the comparison allows it.
- `.reports/tsl/mutation-cost/coverage-copy-fix.md`: the equivalence comparison and the speed-up.

## Instructions

1. Write the fix; apply it as a pnpm patch.
2. At one commit, run one complete area per measured package with and without the fix; compare statuses per mutant key (T-P2-94).
3. Record the speed-up; state in the config comment that the comparison is re-run on every Stryker bump.

## Acceptance criteria

- [x] IDENTICAL mutant statuses at one commit over one complete area per measured package (tsir, front, translate), compared by mutant key; the comparison recorded
- [x] the speed-up is recorded in `.reports/tsl/mutation-cost/coverage-copy-fix.md`
- [x] the re-run-on-every-Stryker-bump rule is written beside the patch registration
- [x] `pnpm install --offline --frozen-lockfile` succeeds on a fresh worktree
- [x] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Out of scope

- Other cost fixes (T-P2-104..106); any change to tests.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-103"; record D-15.

### 2026-12-03T13:40Z · wf39-impl-T-P2-103 · in-progress → review
- Did:
  - The pnpm patch `patches/@stryker-mutator__vitest-runner@10.1.1.patch` changes `dist/src/stryker-setup.js`, registered in `package.json` `pnpm.patchedDependencies`, with the lockfile updated. The patch makes two changes:
    1. A dry run stores only each file's own coverage (`takeMutantCoverage`, emptied in place, because the instrumenter captures the coverage object).
    2. A runtime-activated mutant is cleared in a file-level `afterAll`.
  - `stryker.config.vitest.mjs`: `ISOLATED_PACKAGES = []`, so no mutation run isolates files (translate was `true`). The comment states the re-run rule.
  - `patches/README.md` holds the rule and the upstream issue text.
  - `.reports/tsl/mutation-cost/coverage-copy-fix.md` holds the comparison and the speed-up.
  - New test `tests/stryker-coverage-copy.test.ts` (5 tests). It evaluates the installed setup file with stand-in hooks and starts no process. Not a spawning test.
- Acceptance:
  - IDENTICAL statuses: the baseline is the unpatched runner with `isolate: true`; the fixed side is the patched runner with the committed config. Both ran at the same `src` commit and were compared by T-P2-94 `mutantKey`.
    - translate `type-decls.ts`: 279/279 identical (218 K / 50 S / 11 NC).
    - tsir `groups.ts`: 108/108 identical (88 K / 12 S / 4 NC / 4 Timeout, all Hit limit).
    - front `write.ts`: 16/16 identical (12 K / 4 S).
    - Covering-test sets are identical by test name in all three areas.
    - Whole-package plans: translate 15,211/15,211 identical; front 26,955 identical in what each mutant runs; tsir 52/8,098 differ (see Open).
  - Speed-up recorded in `coverage-copy-fix.md`:
    - dry-run isolation overhead falls 87 % in translate, 60 % in front and 55 % in tsir;
    - translate area CPU 14,164 s → 12,349 s (−12.8 %), under different loads;
    - front's committed `isolate: false` dry run now completes at a peak worker RSS of 2.26 GB (it was out of heap at >14 GB).
  - The re-run rule is in `patches/README.md` and in the `ISOLATED_PACKAGES` comment. It is enforced by `tests/stryker-coverage-copy.test.ts` "is patched by a pnpm patch pinned to the installed runner version".
  - `pnpm install --offline --frozen-lockfile` on a fresh worktree at ec5c5fa8 → exit 0. The patch is applied, and the new test passes there (5/5).
  - `pnpm check` (§7 exception (a): `package.json`, `pnpm-lock.yaml`): the implementer's one run on ec5c5fa8 exits 0.
    - Only the 3 KNOWN-FAILURE `evaluate-decision.differential` tests fail: 3 failed, 14,649 passed of 14,652; 429/430 files.
    - `run-check: all steps passed`; baseline-only: yes. Load 20 to 30.
    - The reviewer's run is still due.
- Cheap gates:
  - `pnpm typecheck:packages` → exit 0.
  - `node scripts/check-front-hygiene.mjs` → ok.
  - `node scripts/check-plan.mjs` → exit 0 (642 valid; the stale-tracker warning is expected on a branch).
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation` → all steps passed.
  - `--step 10-plan-lint` → all steps passed.
  - `npx vitest run tests/stryker-coverage-copy.test.ts` → 5 passed.
  - `tests/stryker-lean-skip.test.ts` → 17 passed (in the full run).
  - No generator output changes, and no `packages/` file is touched, so no package suite or TSIR/Lean step applies.
- Implementer mutations (each applied to the installed setup file or to the config, then restored):
  - drop the runtime-activation `afterAll` → "a runtime-activated mutant is active in each file's tests only";
  - store `ns.mutantCoverage` itself → "each file's meta holds only its own hits" and "a file whose tests hit nothing";
  - replace the coverage object instead of emptying it in place → same two tests;
  - reset only `perTest` → same two tests;
  - reset only `static` → same two tests;
  - invert the `coverage === undefined` guard → same two tests;
  - `ISOLATED_PACKAGES = ["translate"]` → the two `stryker-lean-skip` config tests;
  - `isolate: true` for every package → the same two tests.
  - No survivors.
- Deviations, for the reviewer:
  1. **Scope (§6.3):** `tests/stryker-coverage-copy.test.ts` (the new regression test) and `tests/stryker-lean-skip.test.ts` (its `translate.isolate === true` assertion encodes the restriction this task lifts) were added to `touches` in commit f259f1f2. Out of scope says "any change to tests": I read it as the mutation-judging package tests (D-15: never sample, drop or weaken tests). No package test changed.
  2. **The patch has a second change.** The first patch alone gave 1 status difference in 279 (`type-decls.ts:39:57-39:76 ArrayDeclaration`: Killed with isolation, Survived without). The cause was a runtime-activated mutant that leaked into the next file's collection. The amended patch clears it, and the re-run is identical. This keeps the Goal (identical statuses) and D-15 clause 13.
  3. **Upstream link:** none was filed, because filing acts on a public repository. The issue text is ready in `patches/README.md` for the owner to file. The Deliverable's "upstream issue/PR link" is therefore open.
  4. **Area choice:** the areas are complete single files, not whole packages. A front file that extraction reaches is about 94 % static mutants, each running the whole suite: more than 5 h per side at the current load. So front uses `write.ts`, and the whole-package plan comparison covers front's static mutants. Both sides ran with the same raised time budget (`timeoutMS` 300000, `timeoutFactor` 5), because the committed 30 s budget at load 80 to 95 produced load-induced time-based Timeouts. The first attempt was abandoned for that reason.
- Open:
  - tsir's isolated and shared plans differ for 52 of 8,098 mutants (45 static flags; module-level values built once per worker). This predates this task: tsir was `isolate: false` on `main`, and the patch moves no coverage. A whole-tsir status comparison was stopped at 4,124/8,098 to save time, so whether any status changes is unmeasured. It bears on T-P2-111's tsir basis and is for the orchestrator.
  - Front's 45 source-text dry-run failures (T-P2-102, Finding 1(a)) remain uncovered by any task.


### 2026-12-03T14:45Z · wf39-rev-T-P2-103 · review → in-progress (changes requested)
- Read: the diff against Deliverables / Out of scope / Pitfalls and §7. Tracker diff empty. The diff stays inside `touches`. §7 exception (a) applies (`package.json`, `pnpm-lock.yaml`), so the next approval is a solo merge with the reviewer's one full gate.
- Patch logic checked against the installed sources:
  - `readMutantCoverage` (vitest-test-runner.js) takes the union over files of `static` and `perTest`, so per-file coverage gives the same key sets.
  - The instrumenter's `stryCov_9fa48` captures `cov` once and reads `cov.static` / `cov.perTest` on each call, so the in-place reset is right.
  - With `sequence.hooks` at its default (`stack`), the setup file's `afterAll` runs after the test file's own `afterAll`, so the runtime clear does not cut a test file's teardown short.
- Acceptance, re-run or re-derived independently:
  - Mutant reports re-compared with my own script, keyed by file, location, mutator and replacement; status, static flag and covering-test names by test name:
    - translate `type-decls.ts`: base vs amended patch → 279/279 identical (218 K / 50 S / 11 NC, 186 static). Base vs first patch → exactly 1 differs (`type-decls.ts:39:57-39:76 ArrayDeclaration`, Killed/Survived), as the handoff says.
    - tsir `groups.ts`: 108/108 identical (4 Timeout, all Hit limit).
    - front `write.ts`: 16/16 identical.
  - `pnpm install --offline --frozen-lockfile` on a fresh detached worktree at acd582d4 (sibling directory, removed afterwards) → exit 0. The installed `stryker-setup.js` carries both patch changes.
  - `npx vitest run tests/stryker-coverage-copy.test.ts tests/stryker-lean-skip.test.ts` → 22 passed.
- Cheap gates:
  - `pnpm typecheck:packages` → 0.
  - `check-front-hygiene` → ok.
  - `check-plan` → 642 valid (the stale-tracker warning is expected on a branch).
  - `run-check --step 65-mutation` and `--step 10-plan-lint` → all steps passed.
  - Load 42 to 50.
- Reviewer mutation probes (applied to the installed patched `stryker-setup.js`, then restored; `npx vitest run tests/stryker-coverage-copy.test.ts`):
  - P4: return a deep copy and do not empty → killed (2 tests).
  - P6: store `coverage` itself → killed (2 tests).
  - P7: rebuild `perTest` from its old entries instead of emptying it → killed (2 tests).
  - **P3: clear the runtime mutant in `afterEach` instead of `afterAll` → SURVIVED** (5 passed).
  - **P5: delete the `coverage === undefined` guard → SURVIVED** (5 passed).
- Deviations judged:
  1. Adding the two test files to touches: accepted. `stryker-lean-skip.test.ts` encoded the lifted restriction, and no package test changed.
  2. The second patch change: accepted. The base-vs-first-patch difference is reproduced above.
  3. No upstream link: accepted as an owner action. Filing acts on a public repository. The text is ready in `patches/README.md`.
  4. Single-file areas: accepted for front (more than 5 h per side) and translate (`type-decls.ts` is the T-P2-65 area). tsir's D-15 area is the whole package (T-P2-111). tsir's committed config does not change here, so the open 52-mutant isolated/shared plan difference is pre-existing and goes to the orchestrator (see below), not to this task.
  5. Stopped whole-tsir run: noted. It is not evidence.
- Findings (fix them, then return to review):
  - [ ] **F1 (P3 survivor).** "a runtime-activated mutant is active in each file's tests only" gives each file one test, so clearing in `afterEach` passes. That bug would run every test after a file's first one unmutated (false Survived). Give at least one file two or more tests, and assert that the mutant is active in each of them and undefined at the next file's load.
  - [ ] **F2 (P5 survivor).** No test reaches `takeMutantCoverage` while `ns.mutantCoverage` is undefined. This happens when a worker's first test file loads no instrumented module, for example a test that reads sources as text. Without the guard, `afterAll` throws a TypeError and the file fails the dry run. `sharedWorker` creates the coverage object on the first file whatever happens. Let a file with no load and no test hits run before any coverage exists, and assert that its meta has no `mutantCoverage` (`undefined`) and that the next files still report only their own hits.
  - [ ] **F3 (housekeeping).** `main` moved after the branch point (`stryker.config.gate.mjs` and the mutation-ledger fixtures changed, among others). Rebase onto `main` before you return the task to review, and re-run the two stryker test files plus check-steps 65 and 10.
- Not findings (for the orchestrator, outside this task's change):
  - tsir's isolated and shared plans differ for 52 of 8,098 mutants. A static mutant under isolation runs every test, while shared it runs 1 covering test, so kills can only be lost: the score errs low. This bears on T-P2-111's basis. It is not filed.
  - Front's 45 source-text dry-run failures remain unfiled. They are T-P2-102's open item 1.
- baseline-only: n/a (no full gate run; the review stopped at changes requested).

### 2026-12-03T15:40Z · wf39-impl-T-P2-103 · in-progress → review
- Did (findings of the 14:45Z review):
  - [x] **F1:** the runtime-activation test now gives `/a.test.ts` three tests and `/b.test.ts` two. It asserts the mutant is `"7"` in every test and `undefined` at each file's load. The test is renamed "a runtime-activated mutant is active in every test of each file: the next file loads without it, as with isolation".
  - [x] **F2:** the stand-in instrumenter in `sharedWorker` now creates the coverage object only on the first hit, as `stryCov_9fa48` does when the first instrumented module runs. Before, it created the object on the first file whatever happened. New test "a file that loads no instrumented module and hits nothing, run before any coverage exists, stores no coverage and does not fail":
    - the first file has no load and two tests with no hits;
    - the test asserts that no coverage object exists after it (`[false, true, true]`) and that its meta has `mutantCoverage: undefined`;
    - the next two files each report only their own hits.
  - [x] **F3:** rebased onto `main` (`git rebase main`, no conflicts; HEAD before this entry is f6e31ace). The commits `main` gained (`stryker.config.gate.mjs` `fullMutateScope`, mutation-ledger fixtures, T-P2-83..88 task files) touch none of this task's paths. `pnpm install --offline --frozen-lockfile` in the worktree → exit 0, and the installed `stryker-setup.js` carries the patch.
  - Only `tests/stryker-coverage-copy.test.ts` changed. The patch, configs and report are unchanged.
- Tests:
  - `npx vitest run tests/stryker-coverage-copy.test.ts tests/stryker-lean-skip.test.ts` → 2 files, 23 passed (6 + 17).
- Implementer mutations, applied to the installed patched `stryker-setup.js` and then restored byte-identical (`cmp`):
  - the reviewer's P3, clearing in `afterEach` instead of `afterAll` → killed by "a runtime-activated mutant is active in every test of each file";
  - the reviewer's P5, deleting the `coverage === undefined` guard → killed by "a file that loads no instrumented module … does not fail" (TypeError);
  - re-checked: storing `ns.mutantCoverage` itself → killed (3 tests, the new one included);
  - re-checked: dropping the runtime clear → killed by the runtime-activation test.
  - No survivors.
- Cheap gates (rebased tree, load 23 to 49):
  - `pnpm typecheck:packages` → 0.
  - `node scripts/check-front-hygiene.mjs` → ok.
  - `node scripts/check-plan.mjs` → 643 valid (the stale-tracker warning is expected on a branch).
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation` → all steps passed.
  - `--step 10-plan-lint` → all steps passed.
- Full gate:
  - §7 exception (a) still applies (`package.json`, `pnpm-lock.yaml`). The implementer's one full run (ec5c5fa8, baseline-only: yes) found no failure, so §7 allows no second run.
  - This fix round changes one test file. It is not a package or a check-step.
  - The reviewer's solo full gate on the final rebased tree is still due (§9 step 5).
- Open (unchanged, for the orchestrator): tsir's 52/8,098 isolated/shared plan difference (pre-existing, bears on T-P2-111) and front's 45 source-text dry-run failures (T-P2-102 open item 1) are still unfiled.

### 2026-12-03T16:55Z · wf39-rev-T-P2-103 · review → done (approved, train: solo)
- Read: the diff vs Deliverables / Out of scope / Pitfalls and §7. The tracker diff is empty. The diff stays inside `touches`. The fix round changes only `tests/stryker-coverage-copy.test.ts` and this file; the patch, the configs and the report are unchanged. §7 exception (a) applies (`package.json`, `pnpm-lock.yaml`), so this is a solo merge: the reviewer's one full gate below, then merge.
- Rebase: none was needed. The branch (d25dc119) sits on `main` d261bafa, and `main` did not move during the gate. R4: the task lists no regenerated artifact.
- Patch checked against the installed sources: `stryCov_9fa48` (instrumenter 10.1.1, `syntax-helpers.js`) captures `cov` once and reads `cov.static` / `cov.perTest` on each call, so the in-place reset is right.
- Previous findings, verified:
  - [x] F1: `/a.test.ts` now has 3 tests and `/b.test.ts` 2. Clearing in `afterEach` (and in `beforeEach`, R1 below) is killed.
  - [x] F2: the stand-in creates coverage only on the first hit. Changing the `coverage === undefined` guard's return (R4) is killed. The implementer's guard-deletion kill was not re-run as such; R4 covers the same branch.
  - [x] F3: rebased; merge-base = `main` d261bafa.
- Acceptance, re-run independently:
  - IDENTICAL statuses: I re-compared the worktree's `.tmp/cmp` reports with my own script, keyed by file, location, mutator and replacement, on status (Timeout reason included), static flag, and covering tests by name.
    - translate base vs amended patch: 279/279 identical (218 K / 50 S / 11 NC).
    - translate base vs first patch: exactly 1 differs (`type-decls.ts:39:57-39:76 ArrayDeclaration`, Killed → Survived).
    - tsir: 108/108 identical (4 Timeout, all Hit limit).
    - front: 16/16 identical.
    - In all three areas the covering-test sets are identical.
  - The speed-up is recorded in `.reports/tsl/mutation-cost/coverage-copy-fix.md`. The re-run-on-bump rule is in `patches/README.md` and in the `ISOLATED_PACKAGES` comment.
  - `pnpm install --offline --frozen-lockfile` on a fresh detached worktree at d25dc119 → exit 0. The installed `stryker-setup.js` carries both patch changes, and `tests/stryker-coverage-copy.test.ts` → 6 passed there. The worktree was removed afterwards.
  - `npx vitest run tests/stryker-coverage-copy.test.ts tests/stryker-lean-skip.test.ts` → 23 passed.
  - [x] `pnpm check` exits 0: ticked from the full gate below.
- Reviewer mutation probes. Each was applied to the installed patched `stryker-setup.js`, then restored byte-identical; each ran `npx vitest run tests/stryker-coverage-copy.test.ts`:
  - R1: clear the mutant in `afterEach` → killed (1).
  - R2: do not reset `static` → killed (3).
  - R3: do not reset `perTest` → killed (3).
  - R4: the undefined guard returns an empty coverage object → killed (1).
  - R5: swap `static` and `perTest` in the taken copy → killed (3).
  - R6: store `ns.mutantCoverage` in the vitest ≥ 4.1 branch → killed (3).
  - R7: re-inject the mutant instead of clearing it → killed (1).
  - R8: replace the namespace's coverage object instead of emptying it in place → killed (3).
  - No survivors. The vitest < 4.1 branch is unreachable with the installed vitest 5.0.1.
- Cheap gates:
  - `pnpm typecheck:packages` → 0.
  - `node scripts/check-front-hygiene.mjs` → ok.
  - `node scripts/check-plan.mjs` → 643 valid (the stale-tracker warning is expected on a branch).
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation` and `--step 10-plan-lint` → all steps passed.
- Full gate (reviewer's single run, solo, started at load 20 after the load guard): `pnpm check` on d25dc119 → exit 0.
  - Test Files: 1 failed, 435 passed (436). Tests: 3 failed, 14,718 passed (14,721).
  - The 3 failures are the KNOWN-FAILURE `evaluate-decision.differential` tests.
  - `run-check: all steps passed`.
  - baseline-only: yes.
- Deviations: the implementer's 4 deviations were accepted in the 14:45Z review and are unchanged. The upstream issue link stays an owner action, because filing acts on a public repository; the text is in `patches/README.md`.
- For the orchestrator, still unfiled:
  - tsir's isolated and shared plans differ for 52 of 8,098 mutants. This predates the task and bears on T-P2-111.
  - Front's 45 source-text dry-run failures (T-P2-102 open item 1).
- full gate: solo, pnpm check exit 0 (baseline-only).
