---
id: T-TRK-14
title: "Test the real check-step 10 spawn adapter and step wrapper in a SPAWNING_TESTS test (exit-status propagation, cwd, stderr, root)"
phase: TRK
lane: process
status: done
owner: wf2-impl-T-TRK-14
claimed_at: 2026-11-29T12:09:05Z
size: S
priority: normal
depends_on: [T-TRK-13, T-FLOW-05, T-PIPE-07, T-FLOW-19, T-OUT-16, T-CHK-25, T-BLT-25]
human_gate: null
touches:
  - "tests/check-step-10-adapter.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T15]
fulfils: []
relates: [T-TRK-13, T-TRK-11, T-TRK-02]
---

# T-TRK-14 — The real spawn adapter and step wrapper of check-step 10, tested

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-TRK-13 review (`[claude-filer17]`, its recommended follow-up). T-TRK-13 (`done`) is not edited.
>
> **V8 edges (read from `touches`, 2026-10-05):** the open tasks that list `vitest.config.ts` are T-FLOW-05 (`review`), T-PIPE-07 (`todo`) and the `.plan` task T-P7-03 (`todo`). This task depends on T-FLOW-05 and T-PIPE-07. T-P7-03 (delete the legacy pipeline, a `.plan` task) lists it too but is `todo`, so V8/V10 do not apply (the same call T-TRK-02 made); whoever claims T-P7-03 must rebase over this task's one-line `SPAWNING_TESTS` addition. No other open task lists `vitest.config.ts` (T-RUN-07, T-TRK-09, T-CHK-13 and T-CHK-14 were checked and do not).

## Goal
`scripts/lib/plan-lint-spawn.mjs` and `scripts/check-steps/10-plan-lint.mjs` are exercised for real: a failing `check-plan` makes the step fail, a passing one makes it pass, the child runs in `root`, its stderr reaches the caller, and a step bound to the wrong root fails.

## Why
The T-TRK-13 reviewer left four mutants alive because neither file is tested (testing them is a spawning test, which T-TRK-13 was forbidden to classify because `vitest.config.ts` is contended, tracker V8):
- **(a)** the adapter drops `cwd`;
- **(b)** the adapter ignores the exit status and returns 0. This is the serious one: step 10 could then never fail, and only a manual end-to-end comparison would notice;
- **(c)** the adapter drops stderr (`stdio` ignore);
- **(d)** the step wrapper passes the wrong root.
A fifth class also slips through: the wrapper stops calling `runPlanLint` but keeps the doc comment that names `scripts/check-plan.mjs`, which is all check-step 11 (the DoD-table check, a textual scan) looks for.

## Findings addressed
- **T15** (new, `.tasks/FINDINGS.md`): the spawn adapter and the step wrapper of check-step 10 have no test; (a) to (d) and the wrapper-not-calling-`runPlanLint` mutant survive.

## Decision
- **D-01** (federation, step 10 gate); no behaviour change.

## Why a SPAWNING_TESTS test and not a negative end-to-end check step
A self-test check step would also kill these mutants, but a check step is a registered gate: it needs a DoD-table row and a CCR, adds a permanent step to every `pnpm check`, and a gate that checks the gate is harder to read than a test. The test route needs one line in `SPAWNING_TESTS` (rule (d) of `tests/vitest-projects.test.ts` is satisfied by classifying the file, which is exactly what it asks for), runs in the already-parallel `spawning` project, and gives the same strength because it drives the REAL adapter and the REAL step against a real scratch repo.

## Design
1. `tests/check-step-10-spawn.test.ts` (new) imports the real `defaultGit`/`defaultRunNode` from `scripts/lib/plan-lint-spawn.mjs` and the real `run` of `scripts/check-steps/10-plan-lint.mjs`.
2. Fixture: a scratch repo under `os.tmpdir()` (`mkdtemp`, removed in `afterAll`): a copy of `.plan/`, `.tasks/`, `scripts/` (what `scripts/check-plan.mjs` needs) and `git init` with one commit on branch `main`. The test writes nothing inside the repo tree. A second scratch copy (the "broken" one) differs by one task file whose front matter is invalid, so `check-plan` exits 1 there and 0 in the good copy (derive the break from the loader's own validation, not from a hand-picked string that the checker may later accept).
3. Cases, each against the real code:
   - **exit status**: `defaultRunNode(["scripts/check-plan.mjs"], good)` returns 0 and on `broken` returns 1 (the real status, not `?? 1`); the step `run({ root: broken })` returns non-zero and `run({ root: good })` returns 0.
   - **cwd**: `defaultRunNode(["-e", "process.exit(process.cwd() === <good> ? 0 : 3)"], good)` returns 0 (compare real paths); `defaultGit(["rev-parse", "--show-toplevel"], good)` is the scratch path, not the repo's.
   - **stderr**: run a small child driver (`node -e` importing the adapter by absolute URL) that calls `defaultRunNode` for a script that writes a marker to stderr and exits 0; the driver's captured stderr contains the marker. (The adapter's `stdio` is `inherit`; this test reads it through the driver's pipe.)
   - **wrong root**: the step run with the process cwd on the good copy and `root: broken` must fail, and with the cwd on `broken` and `root: good` must pass, so a wrapper that passes `process.cwd()` or a fixed path fails one of the two.
   - **wrapper calls `runPlanLint`**: the step `run({ root: broken })` returns non-zero and logs the `plan-lint:` line, which a wrapper that only keeps the comment cannot do.
4. `vitest.config.ts`: add `"tests/check-step-10-spawn.test.ts"` to `SPAWNING_TESTS`, kept sorted. Nothing else in that file changes (timeouts stay as T-TRK-06 set them).

## Read first
- `scripts/lib/plan-lint-spawn.mjs`, `scripts/lib/plan-lint-run.mjs`, `scripts/check-steps/10-plan-lint.mjs`, `tests/check-step-10-plan-lint.test.ts` (its mkdtemp copy helper to reuse or mirror), `tests/vitest-projects.test.ts` rule (d), `vitest.config.ts` (`SPAWNING_TESTS`, `TIMEOUTS`), the T-TRK-13 handoff log (reviewer survivors).

## Deliverables
1. `tests/check-step-10-spawn.test.ts` per Design 1 to 3.
2. The one-line `SPAWNING_TESTS` addition.

## Mutation proof (record KILLED/SURVIVED; mutate a copy or restore after each)
- (a) adapter drops `cwd` -> KILLED by the cwd case.
- (b) adapter returns 0 whatever the status -> KILLED by the exit-status cases (`broken` must be non-zero).
- (c) adapter `stdio` ignores stderr -> KILLED by the stderr case.
- (d) the step passes `process.cwd()` or a wrong root -> KILLED by the wrong-root pair.
- (e) the wrapper never calls `runPlanLint` but keeps the doc comment (`return 0`) -> KILLED by the broken-root case.
- (f) the adapter swallows a spawn error (`result.error`) and returns 1 or 0 -> KILLED, or recorded as out of reach with the reason.
- `git status --short scripts tests vitest.config.ts` shows only the touched files after restoring.

## Acceptance criteria
- [x] `npx vitest run --project spawning tests/check-step-10-adapter.test.ts (renamed from check-step-10-spawn.test.ts, see the handoff) tests/vitest-projects.test.ts` exits 0 (rule (d) holds with the new classification); record the count.
- [x] `git diff main --stat` lists only the two `touches` files and this task file; the test leaves nothing in the repo tree (`git status --short` clean after the run).
- [x] (a) to (e) recorded KILLED, none SURVIVED.
- [x] `pnpm check` in the worktree is baseline-only (the diff touches `vitest.config.ts` and `tests/**`, so the full run is required, PROTOCOL §7). It exits 1 while the known baseline fails; ticked only with the explicit `baseline-only: yes` note in the handoff entry.
- [x] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- No `pkill`; nothing under `../qadi`. Never run the step against the primary checkout's `.git`.
- The scratch repo must not inherit `TSL_CHECK_TRACKERS` from the environment; set it explicitly in the child env.
- Keep the test fast: copy only what `scripts/check-plan.mjs` loads; do not copy `node_modules` (link or omit as the existing e2e helper does).
- Do not edit `plan-lint-run.mjs` (process-free, T-TRK-13) and do not move the adapter again.

## Out of scope
- Any change to which branches get the strict form (T-TRK-11); making spawning step tests generally easier (T-TRK-02 territory).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T09:58Z · claude-orchestrator · claimed → todo
- stale-claim released by claude-orchestrator: no branch `tsl/T-TRK-14-*` and none 48 h after claimed_at (PROTOCOL §5); no worktree, no commits to recover.

### 2026-11-29T13:55Z · wf2-impl-T-TRK-14 · in-progress → review
- Did: `tests/check-step-10-adapter.test.ts` (8 tests) drives the REAL `defaultGit`/`defaultRunNode` and the REAL step `run` against two scratch repos under `os.tmpdir()` (`good`: `.plan`, `.tasks`, `scripts`, `spec/README.md`, `node_modules` symlinked, trackers made fresh in process with `--write`, `git init --initial-branch=main` + one empty commit; `broken`: a copy whose first TRK task gets a status built from the loader's exported `STATUS_ORDER` plus a suffix, and the test asserts `validatePlan(loadPlan(broken))` reports `invalid status` for it). Cases: exit status (check-plan 0/1, `process.exit(7)` → 7), cwd (child `realpathSync(process.cwd())` equals root; `rev-parse --show-toplevel` is the scratch path), stderr (child driver over a pipe sees a marker written by the adapter's grandchild), spawn error (non-existent cwd throws), step on good/broken with the `plan-lint:` log line, wrong-root pair (driver with cwd=good root=broken fails; cwd=broken root=good passes). Child envs drop `GIT_*` and set `TSL_CHECK_TRACKERS=1` explicitly; in-process `run` gets `env: { TSL_CHECK_TRACKERS: "1" }`. One line added to `SPAWNING_TESTS`, kept sorted.
- **Deviation (local, keeps the Goal and D-01): the file is `tests/check-step-10-adapter.test.ts`, not `tests/check-step-10-spawn.test.ts`; `touches` amended (§6.3).** Evidence: with the planned name, the new `SPAWNING_TESTS` entry put the word `spawn` (`\bspawn\b` matches `-spawn.`) into `vitest.config.ts`, and rule (d) of `tests/vitest-projects.test.ts` then failed with `tests/vitest-projects.test.ts (reaches a child-process API via vitest.config.ts): add it to SPAWNING_TESTS`. Renaming the file is the only fix inside `touches` that does not weaken the detector or split a string in the config.
- Red first: before the classification line, `npx vitest run tests/vitest-projects.test.ts` → 1 failed (rule (d) names the new file).
- Acceptance:
  - `npx vitest run --project spawning tests/check-step-10-adapter.test.ts tests/vitest-projects.test.ts` → exit 0, 8 passed (vitest-projects.test.ts is in the `unit` project, so `--project spawning` filters it out); `npx vitest run --project unit tests/vitest-projects.test.ts` → exit 0, 7 passed (rule (d) holds); both together without `--project` → 15 passed.
  - `git diff --stat main...HEAD` → the task file, `tests/check-step-10-adapter.test.ts`, `vitest.config.ts` (3 files); no tracker in the diff; `git status --short` clean after the runs (scratch lives under `os.tmpdir()`, removed in `afterAll`).
  - Mutations (script applies each with perl, runs the file, restores with `git checkout`; `git status --short scripts tests vitest.config.ts` clean after): (a) runNode drops `cwd` KILLED (5 failed); (a') git drops `cwd` KILLED (2); (b) `return 0` KILLED (4); (c) `stdio: ["inherit","inherit","ignore"]` KILLED (1); (d) step passes `process.cwd()` to both KILLED (2), to runNode only KILLED (2), to git only KILLED (1, the `branch main` log line), a fixed path (the worktree) KILLED (2); (e) `run` returns 0 without `runPlanLint` KILLED (2); (f) `result.error` swallowed as `return 1` KILLED (1), as `return 0` KILLED (1). None SURVIVED.
  - `pnpm check` (worktree, detached) → exit 1; every step `ok` except `vitest`: 10406 tests, 6 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests, `packages/translate/test/oracle.test.ts` "no request that Node diverged on … (T-TRK-03)" (known failing on main, under diagnosis by another agent), and 2 in `packages/cli/test/oracle-build.test.ts` (T-RUN-09 timeout cases; reason was `lake env lean --version reports ""`, a toolchain probe starved under load). Re-run alone: `npx vitest run --project spawning packages/cli/test/oracle-build.test.ts` → 20 passed; loadavg 17.08 23.15 20.74 before, 15.23 22.33 20.52 after. `tests/check-step-10-adapter.test.ts` passed in the full run (8 tests, 2397 ms). baseline-only: yes (the known baseline plus a load flake that passes alone; nothing in the diff touches the oracle).
  - `node scripts/check-plan.mjs` → exit 0 (520 tasks valid; the stale-tracker warning is by design on a branch).
  - Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`. No generator output can change (no generator input in the diff).
- Open: none. T-P7-03, whoever claims it, rebases over the one `SPAWNING_TESTS` line (the task's V8 note).

### 2026-11-29T13:40Z · wf2-rev-T-TRK-14 · review → in-progress (changes requested)
- Reviewed from a clean worktree of `tsl/T-TRK-14-step10-spawn-test` (d35d36f5). Tracker diff `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. `git diff --stat main...HEAD` → the task file, `tests/check-step-10-adapter.test.ts`, `vitest.config.ts` only.
- Deviation (file renamed to `-adapter`): **accepted**. Reproduced: with the file and the `SPAWNING_TESTS` entry spelled `tests/check-step-10-spawn.test.ts`, `npx vitest run --project unit tests/vitest-projects.test.ts` → 1 failed, `tests/vitest-projects.test.ts (reaches a child-process API via vitest.config.ts)`; restored after. The `--project spawning` filter dropping `vitest-projects.test.ts` is also confirmed; the extra `--project unit` run is the right proof.
- Acceptance re-run: `npx vitest run --project spawning tests/check-step-10-adapter.test.ts tests/vitest-projects.test.ts` → exit 0, 8 passed; `npx vitest run --project unit tests/vitest-projects.test.ts` → 7 passed; both without `--project` → 15 passed; `node scripts/check-plan.mjs` → exit 0 (stale-tracker warnings only, by design on a branch); `git status --short` clean after the runs.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`.
- Independent mutations (each applied with perl, run against `--project spawning tests/check-step-10-adapter.test.ts`, restored with `git checkout`; tree clean after):
  - adapter `status === 0 ? 0 : 1` KILLED (1); adapter `stdio: "pipe"` KILLED (1); adapter `cwd: root + "/.."` KILLED (4); `defaultGit` drops `cwd` KILLED (2); step `return 0 * runPlanLint(...)` KILLED (2).
  - test mutants: `breakOneTask` call removed KILLED (3); `broken = good` KILLED (3); stderr marker written to stdout KILLED (1).
  - **SURVIVED: adapter `?? 1` → `?? 0`** (a child killed by a signal has `status: null`; the adapter then returns 0, so a check-plan killed by OOM/SIGKILL passes step 10).
  - **SURVIVED: step `defaultRunNode(args.slice(0, 1), root)`** (the wrapper drops the `--check-trackers` flag; on `main` a stale tracker then passes step 10, which is the gate's own job, PROTOCOL §2). Every fixture is either fresh (`good`) or invalid (`broken`), so the flags never decide an outcome.
  - **SURVIVED: step `runPlanLint({ root, env: process.env, ... })`** (the wrapper ignores its `env` argument, so `TSL_CHECK_TRACKERS` passed to `run` is lost).
  - survived, not requested: adapter stdout ignored (`["inherit","ignore","inherit"]`; the Goal names stderr only); step `=== 0 ? 0 : 1` (equivalent for the step's contract).
- Probe evidence that the survivors are cheap to kill: `defaultRunNode(["-e", "process.kill(process.pid, \"SIGKILL\")"], cwd)` → 1 on the real adapter; a scratch copy with fresh trackers plus one appended line in `.tasks/TRACKER.md` → `node scripts/check-plan.mjs` exit 0, `--check-trackers` exit 1.
- Findings (all inside `touches`, `tests/check-step-10-adapter.test.ts` only):
  - [ ] **F1** Add a signal case: `defaultRunNode(["-e", "process.kill(process.pid, 'SIGKILL')"], good)` must not return 0 (assert 1, the documented fallback). Kills `?? 0`.
  - [ ] **F2** Add a third scratch copy `stale` (copy of `good` with one line appended to `.tasks/TRACKER.md`, or any change that leaves the plan valid but a tracker stale). Assert: `defaultRunNode(["scripts/check-plan.mjs"], stale)` → 0 and with `--check-trackers` → 1; the real step `run({ root: stale, env: { TSL_CHECK_TRACKERS: "1" } })` → non-zero and `run({ root: stale, env: { TSL_CHECK_TRACKERS: "0" } })` → 0 (the scratch branch is `main`, so the `=0` case is the one that proves `env` is forwarded). Kills the dropped-flag and the ignored-`env` mutants.
  - [ ] **F3** Record the three mutants above as KILLED in the next handoff, and re-run the original (a) to (f) set against the new file.
  - [ ] **F4** (wording) The `pnpm check` acceptance box says "exits 0" but the run exited 1 (baseline plus a load flake); leave it ticked only with the explicit "baseline-only: yes" note in the entry, as now. No change needed if the next full run is baseline-only.
- Full check: not run (§9 step 5 runs only for an approval). baseline-only: n/a.

### 2026-11-29T12:46Z · wf2-impl-T-TRK-14 · in-progress → review
- Did: `tests/check-step-10-adapter.test.ts` only (commit 7d2cba4c), 8 → 11 tests. F1: `defaultRunNode(["-e", "process.kill(process.pid, 'SIGKILL')"], good)` must return 1. F2: a third scratch copy `stale` (copy of `good` plus one line appended to `.tasks/TRACKER.md`; plan valid, tracker stale): `defaultRunNode(["scripts/check-plan.mjs"], stale)` → 0 and with `--check-trackers` → 1; the real step `run({ root: stale, env: { TSL_CHECK_TRACKERS: "1" } })` → non-zero with the `trackers must be fresh (branch main)` line, and `run({ root: stale, env: { TSL_CHECK_TRACKERS: "0" } })` → 0 with the `trackers advisory (branch main)` line (the scratch branch is `main`, so only a forwarded `env` turns strict off). `runLogged` takes an optional env (default `TSL_CHECK_TRACKERS=1`, unchanged for the old cases). F4: the `pnpm check` acceptance box reworded to "baseline-only", ticked with the note below.
- Acceptance:
  - `npx vitest run --project spawning tests/check-step-10-adapter.test.ts tests/vitest-projects.test.ts` → exit 0, 11 passed; `npx vitest run --project unit tests/vitest-projects.test.ts` → 7 passed (rule (d) holds); `npx vitest run tests/check-step-10-adapter.test.ts tests/vitest-projects.test.ts tests/check-step-10-plan-lint.test.ts` → 3 files, 56 passed.
  - `git diff --stat main...HEAD` → the task file, `tests/check-step-10-adapter.test.ts`, `vitest.config.ts` (3 files, no tracker); `git status --short` clean after every run.
  - `node scripts/check-plan.mjs` → exit 0 (520 tasks valid; stale-tracker warnings only, by design on a branch).
  - Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`. No generator input in the diff, so no generator `--check` applies.
  - `pnpm check` (worktree, detached, log `.tmp/full-check.log`) → exit 1; 89 of 90 steps ok, `vitest` FAILED (1): 10409 tests, 4 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests and `packages/translate/test/oracle.test.ts` "no request that Node diverged on was answered by the oracle within the old 20 s window (T-TRK-03)" (known failing on main, being diagnosed by another agent; nothing in this diff touches the oracle). `tests/check-step-10-adapter.test.ts` passed in the run (11 tests, 3013 ms). loadavg 14.68 19.62 19.92 at start, 12.22 12.96 15.68 at the end.
- Tree: `9ba26d99320e2aaa541360dd55a1cb03981305f1` (7d2cba4c, before this entry); base 28152b49 (main has since moved to 570228b7; not rebased, the reviewer rebases per §9).
- Baseline-only: yes (the 3 known differential failures plus the known-on-main oracle T-TRK-03 test; no other failure).
- Probes (private script, each mutant applied with perl to the real file, `npx vitest run --project spawning tests/check-step-10-adapter.test.ts`, restored with `git checkout`; `git status --short scripts tests vitest.config.ts` showed only the test edit afterwards):
  - reviewer survivors: adapter `?? 1` → `?? 0` **KILLED** (1 failed, the SIGKILL case); step `defaultRunNode(args.slice(0, 1), root)` **KILLED** (1, the strict `stale` step case); step `runPlanLint({ root, env: process.env, ... })` **KILLED** (1, the `=0` `stale` step case).
  - original set re-run against the updated file: (a) runNode drops `cwd` KILLED (5); (a') git drops `cwd` KILLED (3); (b) `return 0` KILLED (7); (c) `stdio: ["inherit","inherit","ignore"]` KILLED (1); (d) `process.cwd()` to both KILLED (3), to runNode only KILLED (2), to git only KILLED (2), a fixed path (the worktree) KILLED (3); (e) `return 0` before `runPlanLint` KILLED (3); (f) `result.error` swallowed as `return 1` KILLED (1), as `return 0` KILLED (1). None SURVIVED.
  - not addressed (reviewer: not requested): adapter stdout ignored; step `=== 0 ? 0 : 1` (equivalent).
- Regenerated artifacts: unchanged.
- Flakes: none in this run.
- Evidence: commit 7d2cba4c; `.tmp/full-check.log` in the worktree (untracked).
- Deviations: none new (the earlier file rename stays accepted).
- Open: none.
- Next: F1 to F4 addressed; rebase onto main before the §9 full run.

### 2026-11-29T14:45Z · wf2-rev-T-TRK-14 · review → done
- Re-review of F1 to F4 from the task worktree, then rebased onto main 570228b7 (clean, 6 commits replayed). Tracker diff `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `git diff --stat main...HEAD` → the task file, `tests/check-step-10-adapter.test.ts`, `vitest.config.ts` only (inside `touches`). Deviations: none new; the earlier rename stays accepted.
- F1 (SIGKILL case), F2 (`stale` copy, flag and `env` forwarding), F3 (survivors recorded KILLED) and F4 (box reworded, baseline-only note) verified in the file and by the mutants below. All closed.
- Acceptance re-run (before rebase): `npx vitest run --project spawning tests/check-step-10-adapter.test.ts tests/vitest-projects.test.ts` → exit 0, 11 passed; `npx vitest run --project unit tests/vitest-projects.test.ts` → 7 passed; `node scripts/check-plan.mjs` → exit 0; `git status --short` clean after. After rebase: `npx vitest run tests/check-step-10-adapter.test.ts tests/vitest-projects.test.ts` → 18 passed; `node scripts/check-plan.mjs` → exit 0.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`. No generator input in the diff.
- Independent mutations (private script, perl on the real file, `--project spawning tests/check-step-10-adapter.test.ts`, restored with `git checkout`; tree clean after):
  - adapter: status `>1` clamped to 1 KILLED (1, `exit(7)` case); `result.signal ? 0 : …` KILLED (1, SIGKILL case); `args.slice(1)` HANGS (a bare `node` waits on the inherited stdin; spawnSync cannot be interrupted by the vitest timeout, so the run never completes: not a silent pass); appends `--check-trackers` KILLED (6); `defaultGit` cwd overridden to `process.cwd()` KILLED (3); stdin `ignore` SURVIVED (equivalent: check-plan reads no stdin).
  - step: forces `TSL_CHECK_TRACKERS=1` KILLED (1); forces `=0` KILLED (3); `runNode` result zeroed KILLED (3); `git` fixed to `"main\n"` SURVIVED (equivalent on a scratch repo whose branch is main; the implementer's git-root mutant was killed).
  - test: the `stale` fixture left fresh KILLED (2); the advisory env replaced by strict KILLED (1); SIGKILL replaced by `exit(1)` SURVIVED (expected: a weakening of the probe, not of a check).
- R4: the task lists no regenerated artifact; nothing to regenerate.
- Full check on the rebased tree (detached, `.tmp/full-check.log`) → exit 1; 89 of 90 steps ok, `vitest` FAILED: 10432 tests, 5 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests, `packages/translate/test/oracle.test.ts` "no request that Node diverged on … (T-TRK-03)" (known failing on main, being diagnosed elsewhere), and `packages/cli/test/oracle-build.test.ts` "processProgramOracleAsync (SIGTERM ignored …)" with reason `lake env lean --version reports ""` (the toolchain probe starved under load, the same flake the implementer saw). Re-run alone: `npx vitest run --project spawning packages/cli/test/oracle-build.test.ts` → 20 passed; loadavg 4.87 10.52 12.21 before, 4.05 9.97 12.00 after (§11.10). `tests/check-step-10-adapter.test.ts` passed in the run (11 tests, 3409 ms).
- baseline-only: yes (the known baseline, the known-on-main T-TRK-03 oracle test, and one load flake that passes alone; nothing in the diff touches the oracle or the Lean toolchain).
- Outcome: approved; merged with `git merge --ff-only` from the primary checkout, both trackers regenerated on main.
- Main moved after the full run (570228b7 → a2a5b101: T-CHK-43 in `packages/front`, T-RUN-13 in `packages/cli` and `docs/cli.md`; neither touches `tests/`, `scripts/` or `vitest.config.ts`). The first `--ff-only` failed and released the lock; rebased again and re-ran what those commits can affect (§9): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; check-steps 72 (TSIR goldens) and 74 (Lean corpus) → 0; `npx vitest run tests/check-step-10-adapter.test.ts tests/vitest-projects.test.ts packages/cli/test/drt.test.ts packages/cli/test/verify.test.ts packages/front/test/lower-panic.test.ts packages/front/test/mono-defaults.test.ts packages/front/test/mono-inference.test.ts` → 7 files, 272 passed; `node scripts/check-plan.mjs` → exit 0. No full re-run: the new commits do not touch this task's package.
