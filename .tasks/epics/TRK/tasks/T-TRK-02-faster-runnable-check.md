---
id: T-TRK-02
title: "Make `pnpm check` runnable to the end and parallel: vitest projects, a strict known-failures ratchet, pooled steps, a load cap"
phase: TRK
lane: process
status: in-progress
owner: claude-impl-trk02
claimed_at: 2026-10-04T15:26Z
size: L
priority: normal
depends_on: []
human_gate: null
touches:
  - "vitest.config.ts"
  - "scripts/run-check.mjs"
  - "scripts/check-determinism.mjs"
  - "scripts/check-steps/51-lake-tslean-tests.mjs"
  - "scripts/check-steps/52-lake-tslean-examples.mjs"
  - "scripts/check-steps/README.md"
  - "scripts/lib/check-slots.mjs"
  - "scripts/lib/check-pool.mjs"
  - "scripts/lib/known-failures.mjs"
  - "tests/known-failures.json"
  - "tests/check-slots.test.ts"
  - "tests/check-pool.test.ts"
  - "tests/run-check-known-failures.test.ts"
  - "tests/vitest-projects.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T3, T4]
fulfils: []
relates: [T-TRK-01, T-TRK-03]
---

# T-TRK-02 — Make `pnpm check` runnable to the end and parallel

> **Split (2026-10-04, PROTOCOL §6.5).** This task was filed as one L task that waited for T-PIPE-06 (the tracker's V8 rule: its test-side deliverables touch `packages/cli/test/verify.test.ts`, `packages/translate/test/oracle.test.ts` and `scripts/gen-loop-examples.mjs`, which other open tasks own). That put the biggest lever (vitest 952 s to about 250 s) at the end of the programme. It is now two tasks: **T-TRK-02 (this one) is the infrastructure** and depends on nothing; **T-TRK-03** carries the test-side and conflicting-file deliverables and waits for T-PIPE-06 and for this task. Nothing was dropped or weakened: deliverables 2 and 3 and the `gen-loop-examples.mjs` and `axiom-audit.test.ts` parts of deliverable 4 of the original moved to T-TRK-03 with their instructions, tests, acceptance and pitfalls.

## Goal
After this task `pnpm check` reaches its last step on `main` and on every task branch, and the heavy part of it runs in parallel:
- `exit 0` means "no unexpected failure, and every known failure is still failing for its stated reason". The three environment failures of `tests/differential/evaluate-decision.differential.test.ts` no longer abort the run before check-steps 49–82.
- The Lean-free vitest files run in parallel; the process-spawning files run with limited concurrency; the script-side duplicates are gone; every step prints its duration; machine-wide load is capped.
- The test-side waits and duplicated test gates are removed by T-TRK-03, which lands after this task.

## Why
All numbers below are **measurements on a shared, loaded machine** (load average 7–80 on 12 cores, 9 agent sessions) unless marked ESTIMATE. They come from three expert reports of 2026-10-04: `PERF-vitest.md`, `PERF-steps.md`, `PERF-process.md` (scratchpad of the filing session; the figures are copied here so the task stands alone).

- **T3, `pnpm check` cannot finish.** `tests/differential/evaluate-decision.differential.test.ts` fails 3 tests on `main` (`TypeError: fiber.succeedWith is not a function`): the sibling `../qadi` resolves `effect@4.0.0`, this repo `4.0.0-rc.117`. The owner decided **not** to touch `../qadi`. `scripts/run-check.mjs:224` runs `pnpm vitest run` through `run()`, which exits on the first non-zero status, so check-steps 49–82 (typecheck, front-hygiene, goldens, corpus, every Lake gate, DRT, scenarios, seam) never run. PERF-process counted **23 of 23 reviews** with `pnpm check` exit 1 and only the 3 baseline tests failing; every implementer and reviewer then runs `scripts/check-steps/49..82` by hand, so PROTOCOL §7 ("`pnpm check` exits 0") and §9.4 ("main must stay green") are waived silently and the real gate is an unrecorded manual procedure. T-SRC-03 hit a `70-front-hygiene` failure only because someone ran the steps by hand.
- **T4, `pnpm check` is slow and oversubscribes the machine.** (This task closes the infrastructure part; T-TRK-03 closes the test-side part. Both list T4.)
  - Vitest is more than 80% of the chain: 952 s serial (201 files, 6449 tests; sum of file durations 889 s), 837 s and 1066 s in two other loaded runs. The non-vitest part is cheap: about 94 s (fixtures, static gates) plus about 108 s (check-steps), serial.
  - The 56 files that spawn lake/lean/CLI/tsl-oracle take 714 s (80%); the 145 pure-TS files take 175 s. The top 10 files are 75% of file time. `fileParallelism: false` (`vitest.config.ts:11`) leaves the machine at about one core for work that is mostly child-process wall time (all Lean calls are `spawnSync`/`execFileSync`).
  - Measured with file parallelism on, `isolate: false`, `pool: "threads"`: light files 157 s serial vs 86 s parallel; heavy files 714 s serial vs 208 s at 4 workers; all files 364 s (3 workers), 268 s and 246 s (6 workers, two runs), 320 s (10 workers, oversubscribed, not better). Same 3 baseline failures every time, 5 parallel runs, no order dependence seen. All parallel timings were taken at load 20–70, so they are pessimistic upper bounds. Floor with file-level parallelism: about 3–5 min, because `verify.test.ts` alone is 282 s serial (T-TRK-03 lowers that floor).
  - Script-side duplicated or wasted work (this task): step 14 is 47 fixtures x 4 sequential spawns (`scripts/check-determinism.mjs`; 26.6 s clean, 44 s loaded); the 46 `check(...)` steps take 30.6 s serial vs 13.9 s with a pool of 4; `TsLean` is kernel-audited twice (`51-lake-tslean-tests.mjs:11` and `52-lake-tslean-examples.mjs:24`, 6.1 s).
  - Test-side and conflicting-file waste (T-TRK-03, listed for context): `verify.test.ts:66-76` runs `verify --gate` on the corpus twice (one gate = 24 s warm, about 18 s of it audit/kernel replay, which steps 49/72/74–78 already do); `oracle.test.ts` waits a fixed 20 s on every divergent request (lines 322, 366, 451) though the Node side gives up at 3 s (about 100 s of pure waiting, ESTIMATE from reading the code); step 53 sleeps 4 x 5 s sequentially (`scripts/gen-loop-examples.mjs:154-190`, step 20.9 s).
  - The comment at `scripts/run-check.mjs:10-13` says the `--prelude` checks need `lake build EffectLean` first. Verified false: with `.lake` moved away all six `--prelude` checks returned `"gate": "pass"` (the prelude is text concatenation, `src/cli.ts:174-178`). The stale ordering constraint blocks pooling.
  - Load causes flakes and ENOSPC, not only slowness: at least 5 of 23 reviews adjudicated a load flake (T-CHK-01, T-SRC-02, T-REF-01, T-BUG-06, T-BUG-01), one an ENOSPC from vitest temp dirs; an earlier vitest run left about 31 GB of stale directories in `/var/folders`.

## Findings addressed
- **T3, fully:** a strict known-failures ratchet makes `pnpm check` run to the end, and an unexpected failure (or a listed test that now passes) still fails it.
- **T4, the infrastructure part:** the vitest projects, the script-side fixes below, the load cap, the disk guard and the per-worktree TMPDIR. T-TRK-03 closes the remaining test-side part (`verify.test.ts`, `oracle.test.ts`, `gen-loop-examples.mjs`, `axiom-audit.test.ts`); T4 is closed when both are done (V5 and T-TRK-EXIT cover both).

## Decision
- **D-01** (federation): this is a plan-tooling task of the TRK epic and it must keep the two roots validating; it adds no rule and changes no `.plan` process text (see Out of scope).
- D-11 (regenerated artifacts) is cited by T-TRK-03, which is the task that touches `verify.test.ts` (the staleness gate of `corpus.report.digest.json`). This task does not touch that gate.

## Read first
- `vitest.config.ts` (all); `scripts/run-check.mjs` (all; `run()` and the exit at `:224`; header comment `:10-13`); `scripts/check-steps/README.md`.
- `scripts/check-determinism.mjs:229-231` (why two fresh processes per fixture are essential) and `:308`; `scripts/check-steps/14-determinism.mjs`, `51-…`, `52-…`.
- `.plan/PROTOCOL.md` §6 step 5, §7, §9.4.
- Prototype of the slot semaphore: `perfsteps-mine/slot.mjs` in the filing session's scratchpad (about 30 lines; copy the idea, not the race: see Pitfalls).

## Deliverables
1. **Vitest projects** (`vitest.config.ts`, `tests/vitest-projects.test.ts`). Replace the single serial config with `test.projects` (vitest 5.0.1), keeping `isolate: false` and `pool: "threads"` everywhere:
   - **`gherkin`**: `features/**/*.steps.test.ts` with exactly today's settings (`fileParallelism: false`, `tags`, the `gherkinWatchTriggers` plugin). Scenario isolation still comes from `WorldLive`, not module isolation.
   - **`spawning`**: the 56 files that spawn lake/lean/CLI/tsl-oracle, with limited concurrency (`maxWorkers` from `TSL_VITEST_SPAWN_WORKERS`, default `2`).
   - **`pure`**: every other file matched by today's include globs (about 145), with `fileParallelism: true` and `maxWorkers` from `TSL_VITEST_WORKERS` (default `4`, accepted range 4–6; larger values are clamped).
   - The `spawning` split is an **explicit committed list** of files, not a heuristic. `tests/vitest-projects.test.ts` fails if (a) a file in the list no longer exists, (b) a file is in two projects, (c) a test file under the include globs is in no project, or (d) a test file outside the list statically references a child-process API (`child_process`, `spawn`, `execFile`, `execa`) or one of the repo's CLI/Lean runner helpers, i.e. a new spawning test must be classified. A new Lean-free test file needs no edit to the list (it defaults to `pure`); this keeps every other open task free of an edit to this task's files, while the new-spawning-file case (d) is still caught.
   - **Serial escape hatch:** `TSL_VITEST_SERIAL=1` makes every project `fileParallelism: false` (the current behaviour), for debugging an order-dependent file. Documented in the README of deliverable 5.
2. **Scripts.**
   - `scripts/check-determinism.mjs` (step 14): process the 47 fixtures through a pool (default 4, from `TSL_CHECK_JOBS`), keeping two fresh processes per fixture and per pass.
   - `scripts/run-check.mjs`: run the `check(...)` steps through a pool (default 4) after deleting the stale comment at `:10-13`. Verify the claim by running the six `--prelude` checks with `.lake` removed (as the expert did) and record the result in the handoff. Keep the first-failure fail-fast: the pool stops launching, lets running children finish, and prints the failing step's output in order.
   - `scripts/check-steps/51-lake-tslean-tests.mjs` / `52-lake-tslean-examples.mjs`: audit `TsLean` once (drop the duplicate). The summary line for `TsLean` is still printed once. The module files and titles stay (DoD-table traceability, `check-dod-table.mjs`).
   - `scripts/lib/check-pool.mjs`: the small bounded-concurrency pool used by the call sites above and by T-TRK-03 for `gen-loop-examples.mjs` (no new dependency).
   - (`scripts/gen-loop-examples.mjs` is **not** edited here: it moved to T-TRK-03, see Out of scope.)
3. **Known-failures ratchet and ordering** (`scripts/run-check.mjs`, `tests/known-failures.json`).
   - `tests/known-failures.json` is a list of `{ id, reason, owner, retiredBy }`, where `id` is the full vitest test id (file + full name). It starts with the 3 `evaluate-decision.differential` tests (reason: `../qadi` resolves `effect@4.0.0`, this repo `rc.117`; owner: the human owner; `retiredBy`: the task or decision that removes the sibling mismatch). `../qadi` is **not** modified.
   - `run-check` runs vitest with the JSON reporter and compares: a failing id that is not listed fails the check (printed with its error); a listed id that **passes** also fails the check ("remove it from `tests/known-failures.json`"), so the list only shrinks; a listed id that is missing from the run (renamed or deleted) fails too. A listed id that still fails is reported as `KNOWN-FAILURE <id>` on every run so the debt stays visible. After a green ratchet, the run **continues** with check-steps 49–82.
   - **Order:** cheap gates first (static pre-checks, check-steps 10–14 and the fast 60/70–79/82 modules), the long vitest **last**. Do not rename or renumber any step module (`check-dod-table.mjs`).
   - **Durations:** every step prints `STEP <name> <ms>` as it ends and a sorted summary table at the end of the run, including on failure.
4. **Load control** (`scripts/lib/check-slots.mjs`, `scripts/run-check.mjs`).
   - `TSL_CHECK_JOBS`: the in-process concurrency cap of the pools of deliverable 2 (default `min(4, cores/3)`; `1` restores serial behaviour).
   - A machine-wide `mkdir`-based counting semaphore (slot directories under `${TSL_SLOT_DIR:-<os tmpdir>/tsl-check-slots}`, capacity `TSL_SLOTS`, default `floor(cores / 4)`, at least 1) taken by `run-check` for its heavy phases (the vitest run and the Lake group). Each slot records its owner (`pid`, host, start time, task/worktree path). Stale-owner reaping: a slot whose owner pid is dead on this host is reaped; the reaper must claim it atomically (rename to a unique name, re-check, then remove) and must never remove a slot whose owner is alive or unreadable. Released on exit and on SIGINT/SIGTERM.
   - **Free-disk guard:** `run-check` refuses to start a heavy phase with less than `TSL_MIN_FREE_GB` (default 5) free on the temp volume, with a message naming the stale-directory sweep.
   - **Per-worktree TMPDIR:** `run-check` sets `TMPDIR` for every child to `<worktree>/.reports/tmp/check-<pid>` (the `.reports/tmp/` path is already git-ignored) and removes it at the end of the run, green or red. Vitest temp dirs (`tsl-scenario-*`, `tsl-verify-*`, axiom-audit scratch) are then removed with it. `el-check-*` dirs are unaffected.
5. **Docs.** A short "Knobs" section in `scripts/check-steps/README.md`: `TSL_VITEST_SERIAL`, `TSL_VITEST_WORKERS`, `TSL_VITEST_SPAWN_WORKERS`, `TSL_CHECK_JOBS`, `TSL_SLOTS`, `TSL_SLOT_DIR`, `TSL_MIN_FREE_GB`, the known-failures file and how a failure leaves it, and the `STEP` line format. Do not edit `.plan/PROTOCOL.md` or `.tasks/README.md` (T-TRK-01 owns them).

## Interface
```ts
// tests/known-failures.json
type KnownFailure = { id: string; reason: string; owner: string; retiredBy: string }

// scripts/lib/check-slots.mjs
export function acquireSlot(opts?: { dir?: string; slots?: number; owner?: Record<string, unknown> }): Promise<{ release(): void }>
export function reapStaleSlots(dir: string): string[]          // returns the slot names it reaped; never touches a live owner

// scripts/lib/check-pool.mjs
export function runPool<T>(items: readonly T[], width: number, worker: (item: T) => Promise<number>): Promise<{ failed: T[] }>

// run-check output contract
// STEP <name> <ms>             one line per step, as it ends
// KNOWN-FAILURE <test id>      one line per still-failing listed test
```

## Instructions
1. Branch off `main` and record the baseline in the handoff: a serial vitest JSON report (`TSL_VITEST_SERIAL=1`, JSON reporter) and the per-step times of a full run. All later comparisons use that report. (T-TRK-03 reuses this baseline.)
2. Deliverable 3 first (it makes every later run complete). Land the ratchet with the 3 known failures and prove: an unlisted failing test fails the check; removing one id from the list fails it; a listed test made to pass (temporarily) fails it with the "remove it from the list" message.
3. Deliverable 2 (pools, duplicate audit, stale comment). After each, prove the same pass/fail with a mutation (see Acceptance).
4. Deliverable 1 (projects). Classify the files, add the classification test, then run the full suite in the parallel mode three times and once with `TSL_VITEST_SERIAL=1`.
5. Deliverable 4 (slots, disk guard, TMPDIR). Test the semaphore with real child processes (capacity 2, four contenders, a slot owned by a dead pid is reaped, a slot owned by a live pid is **not**).
6. Deliverable 5, then regenerate the trackers (`node scripts/check-plan.mjs --write` if T-TRK-01 has merged, else `node .tasks/tracker.mjs --write`).

## Tests replaced (deleted / moved)
- **New at the interface:** `tests/check-slots.test.ts` (capacity, owner record, stale reaping, no removal of a live owner, release on exit); `tests/run-check-known-failures.test.ts` (unexpected failure fails; listed-but-passing fails; listed-but-missing fails; still-failing listed test is reported and does not fail); `tests/vitest-projects.test.ts` (the classification rules of deliverable 1).
- **Deleted:** none in this task. The test-side deletions (second `verify --gate`, `axiom-audit.test.ts` "the repository's TsLean library passes", the repeated audits in the scratch-proof `verify` tests) moved to T-TRK-03 because they live in files other tasks own.
- **Kept unchanged (regression guards):** every test file outside the list above; `packages/drt/test/run.test.ts` entirely; all Gherkin steps files; the `lean-toolchain.test.ts` seam test.

## Acceptance criteria
- [ ] Pass/fail **set** identical to the serial run over 3 repeated parallel runs: `vitest run --reporter=json` in the parallel mode (3 times) and with `TSL_VITEST_SERIAL=1` (once); the sorted `(file, fullName, status)` sets are identical, and the only failures are the 3 listed tests. Wall time is reported against the measured baseline (serial 952 s; parallel 246–268 s at 6 workers, measured at load 20–70). **Target:** at most 300 s on the same loaded machine, and below 200 s at load under 10 (ESTIMATE, not yet measured quiet). A run slower than 400 s fails the criterion. (This target does not rely on the T-TRK-03 test-side savings: the measured 246–268 s were taken without them.)
- [ ] `pnpm check` reaches the last step and exits 0 with exactly the 3 `KNOWN-FAILURE` lines; check-steps 49–82 run in that same invocation (the output contains `STEP 82-lean-seam`).
- [ ] Ratchet strictness: (a) make one extra test fail (mutation) → `pnpm check` exits 1 and names it; (b) make a listed test pass or delete its id from the run → exit 1; (c) empty the list → exit 1 listing the 3 tests. All three reverted before the commit.
- [ ] Classification: `tests/vitest-projects.test.ts` passes; a throwaway new Lean-free test file is accepted without editing the list; a throwaway new test file that calls `spawnSync` outside the list makes it fail (both mutations reverted).
- [ ] Scripts (deliverable 2): step 14 takes at most 12 s clean (from 26.6 s) and exits 1 when `Math.random()` is injected into one emitted file; the pooled `check(...)` steps produce the same exit codes as the serial loop; `rg -n "check-lean-axioms|\"TsLean\"" scripts/check-steps/51-* scripts/check-steps/52-*` shows `TsLean` audited exactly once across the two modules.
- [ ] Stale comment: `rg "needs .lake build EffectLean|lake build EffectLean has" scripts/run-check.mjs` → no match, and the handoff records the six `--prelude` checks passing with `.lake` moved away.
- [ ] Load control: `tests/check-slots.test.ts` passes; with `TSL_CHECK_JOBS=1` the run is serial and gives the same exit code; after a green `pnpm check` the per-worktree TMPDIR directory no longer exists and `/var/folders` gained no `tsl-*` directory (`find "$TMPDIR_OLD" -name 'tsl-*' -newer <marker>` → none); starting with `TSL_MIN_FREE_GB=100000` refuses to start a heavy phase.
- [ ] `STEP <name> <ms>` lines exist for every step and a summary table is printed, including on a failing run.
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0 (before T-TRK-01 merges: `node .tasks/tracker.mjs` exits 0)

## Pitfalls
- **Timings are noisy.** Every figure in Why was taken at load 7–80 on a shared machine; parallel numbers are upper bounds, "ESTIMATE" figures are not measurements. Re-measure, record `uptime`, and do not tune the targets to one quiet run.
- **`vitest related` / `--changed` cannot see CLI-spawning tests.** `verify.test.ts`, `cross-module-ref.test.ts`, `oracle.test.ts`, `ts_lean_verify`, `tsl-census-e2e`, `drt/run.test.ts` and `lean-toolchain.test.ts` run `packages/*/src` through child CLIs; a change under `packages/front/src/lower` would not select them. Do not use `related` to decide which files run in `pnpm check` (tiered checks are out of scope for exactly this reason).
- **Do not enable Lake's artifact cache** (`LAKE_ARTIFACT_CACHE=true`). It builds fast but does not place `.olean` files under `.lake/build/lib/lean`, so `check-lean-axioms` and `lean-scenarios` fail with "object file ... does not exist" (4 of 7 scenarios failed). It would need changes in `packages/cli/src/lean`.
- **Concurrent `lake build` in one checkout:** it passed 5 of 5 times here (Lake serialises) but no workspace lock was observed. `oracle.test.ts` and `drt/run.test.ts` run `lake build tsl-oracle` themselves, so vitest must keep running **after** the Lake group of steps, and the `spawning` project stays at a low worker count.
- **`isolate: false` shares module state across files.** Moving files into a parallel project is safe only because each file already passed in 5 parallel runs; keep the classification test, and if a file proves order-dependent put it in the serial project, never turn isolation on (`isolate: true` was not measured on this suite).
- **Load-flake budgets already exist** (`record-field-accounting.test.ts:58`, `check-isolation.test.ts:70`). Parallelism raises load; do not lower any existing timeout, and keep sub-second instances where a test asserts timing.
- **The ratchet must be strict in both directions.** A lenient "known failures may fail" without the passing-listed check lets the list grow stale and hides the fix; a name-only match (without the file) can mask a different test of the same name. Match the full id.
- **Slot reaping races.** The prototype does `mkdir` then `writeFileSync(pid)`: another process can read the directory in between (empty owner file). Treat an unreadable owner as live, claim a stale slot by renaming it first, and re-check the owner after the rename. A pid can be reused after a SIGKILL; also compare the recorded start time. Never `rmSync` a directory you did not create unless the owner is provably dead on this host. Capacity 0 must be rejected, not wait forever.
- **`run()` exit semantics.** Today the first failing step calls `process.exit`. With pools and the ratchet keep fail-fast (no new work after the first failure) and keep the exit code non-zero; the `STEP` summary must still print.
- **DoD traceability.** `spec/scripts/check-dod-table.mjs` ties step modules and `run-check` text to `spec/process/definitions-of-done.md`. Keep every module file and title; if the step list the DoD names changes, update the table in the same commit (append-only rule).
- **Shared files (the reason for the split).** This task touches only files that no other open `.tasks` task owns (checked against every open task's `touches` on 2026-10-04: `vitest.config.ts`, `scripts/run-check.mjs`, `scripts/check-determinism.mjs`, the step modules 51/52 and the new files are touched by no other `.tasks` task; the `.plan` tasks T-P7-02 and T-P7-03 list some of them but are `todo`, so V10 does not apply), so it has no `depends_on` and can be claimed now. Do not add `verify.test.ts`, `oracle.test.ts`, `gen-loop-examples.mjs` or `axiom-audit.test.ts` to this task's edits: they belong to T-TRK-03, which is ordered after the tasks that own them. If another task's `touches` starts to overlap this task's files, add the ordering edge in the plan (PROTOCOL §6.5); do not silently edit.
- **Do not edit `../qadi`** to make the 3 tests pass; the owner decided against it. The list entry is the interim record.
- **New test files in other tasks.** The project classification must not force other tasks to edit `vitest.config.ts` for a Lean-free test; only a new process-spawning test must be added to the `spawning` list (rule (d) of deliverable 1).

## Out of scope
- The test-side deliverables and the files other tasks own, moved to **T-TRK-03**: `packages/cli/test/verify.test.ts` (duplicate corpus gate, audit/replay duplication), `packages/translate/test/oracle.test.ts` (fixed 20 s waits), `scripts/gen-loop-examples.mjs` (four sequential 5 s kill-timeout children), and the duplicate-audit dedupe in `packages/cli/test/axiom-audit.test.ts`.
- Protocol changes: tiered checks (`--tier 0|1|2`), the landing script and queue, the sentinel, the ledger keyed by tree hash, lock-script hygiene, concurrency limits on agents (PERF-process R2, R3, R5, R6). Those change `.plan/PROTOCOL.md` and need a decision record.
- The `.lake` clone recipe for new worktrees (`cp -Rc` from a quiescent warm `.lake`: 0.25 s, build 0.16 s no-op instead of 69 s / 300 CPU-s cold). Documented only, no script, no repo change.
- The multi-library single-pass audit in `packages/cli/src/lean/audit.ts` and `scripts/check-lean-axioms.mjs` (ESTIMATE 15–20 s of the about 33 s audit time; medium risk because it backs `ts-lean verify`). Candidate follow-up.
- `isolate: true` and `vitest --shard` (not measured on this suite; sharding on one machine only adds start-up cost).
- Sharing one built Lake workspace per file in `features/ts_lean_verify`, `cross-module-ref` and the census test (ESTIMATE 30–60 s, medium effort), and running `verify.test.ts` against recorded toolchain answers (PERF-steps D7, about 88 s, needs design work). Follow-up candidates.
- A content-addressed cache of the legacy `check` runs (PERF-steps R6).
- Editing `../qadi` or pinning its `effect` version.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T19:00Z · claude-impl-trk02 · in-progress → review
- Did: `scripts/run-check.mjs` rewritten around one `finish()` exit path: `STEP <name> <ms>` per step plus a sorted `STEP-SUMMARY` (also on failure), pooled `check(...)` steps (contracts first, then the pool, then the report scripts), stale `lake build EffectLean` ordering comment removed (`lake-build:EffectLean` now opens the heavy phase), heavy phase = free-disk guard + machine-wide slot, then check-steps 49-82 in numeric order, vitest LAST under the known-failures ratchet, per-worktree `TMPDIR=.reports/tmp/check-<pid>` removed at the end (dead earlier `check-<pid>` dirs swept at start). New: `scripts/lib/check-pool.mjs`, `scripts/lib/check-slots.mjs` (rename-of-a-populated-dir acquisition, claim-by-rename reaping with re-check and hand-back, owner = pid+host+start+`ps lstart`), `scripts/lib/known-failures.mjs` (added to touches), `tests/known-failures.json` (3 entries, reason/owner/retiredBy). `vitest.config.ts`: projects `gherkin` (serial, tags, watch plugin), `spawning` (explicit 58-file list), `unit`. `check-determinism.mjs`: async 47-fixture pool (two fresh processes per fixture and pass kept). Step 52 no longer audits `TsLean` (step 51 does). README: run order, knobs, ratchet, partial modes. Tests: `tests/check-slots.test.ts` (12), `tests/check-pool.test.ts` (added to touches), `tests/run-check-known-failures.test.ts` (14), `tests/vitest-projects.test.ts` (5).
- Acceptance (all timings are on a LOADED shared machine; estimates labelled):
  - Pass/fail SET: baseline = ORIGINAL config, serial, JSON reporter (`scratchpad/trk02/baseline-serial.json`, clone of the claim tree, load 9-14): 805 s. Final config, default workers, 3 runs: 283 s (load 8-11), 292 s, 343 s (load 20-50, other agents); the sorted (file, fullName, status) multiset of all 6673 assertions outside `tests/differential` is IDENTICAL to the serial baseline in all 3 runs (`cmp.mjs`), 0 failures; `tests/differential` (27 files, 155 assertions, baseline re-run with `../qadi` reachable) identical in all 3 runs, the only failures are the 3 listed tests. The 4 new test files pass. Not run: a full `TSL_VITEST_SERIAL=1` pass (the coordinator asked for one confirmation only; the original-config serial run is the same behaviour); the hatch was verified on a subset (`tests/differential`, `packages/tsir/test`, check-pool: same 3 failures). One transient extra failure showed in the first subset run at load 22 (not reproduced in 3 reruns, not identified); watch for it.
  - Wall time: serial 805 s (load 9-14) -> 283-292 s at load about 10 (target 300 s met), 343 s at load 20-50; never above the 400 s limit. The expert report (952 s serial; 246-268 s at 6 workers, load 20-70) is consistent. Not measured quiet (below 200 s target at load < 10 is an ESTIMATE, unconfirmed: load never fell below 7).
  - `pnpm check` (log `scratchpad/trk02/fullcheck.log`): EXIT 0 in 810 s at load 30-50 (vitest 552 s of it under that load), 86 STEP lines, `STEP 82-lean-seam` present, exactly 3 `KNOWN-FAILURE` lines, `ratchet: 6866 tests, 0 unexpected ... OK`. After it: `.reports/tmp/check-<pid>` gone, no new `tsl-*` in the user temp dir, slot dir empty.
  - Ratchet mutations against REAL vitest (`run-check --vitest-only`): extra failing test -> exit 1 naming it; listed id of a passing test -> exit 1 "remove it from tests/known-failures.json"; listed id absent -> exit 1 "did not run"; one id deleted -> exit 1 UNEXPECTED; list emptied -> exit 1 listing the 3. Six source mutations of `known-failures.mjs` (ignore passing / missing / unexpected / file-level / duplicates, title-only id) each fail `run-check-known-failures.test.ts`. All reverted.
  - Classification mutations: throwaway Lean-free file accepted with no list edit; throwaway `spawnSync` file, and a file importing the lean-probe helper, fail rule (d); nonexistent list entry fails (a); pure no longer excluding the list fails (b); an extra exclude fails (c); dropping `loops.test.ts` from the list fails (d). Reverted.
  - Step 14: 47 fixtures, pooled 18 s vs 63 s serial (`TSL_CHECK_JOBS=1`) at load 45 (26.6 s clean serial in the report, 12 s clean target NOT confirmable at this load); `Math.random()` appended to one emitted file -> exit 1 "difference in fixtures/apps/ledger-service.ts Lean: first differing byte offset 1876". Reverted. A broken proof in the pool -> `pnpm check` exit 2 with the failing step named and the summary printed.
  - Steps 51/52: `TsLean` audited once (51); 52 audits `TsLean.Examples`. Stale-comment `rg` no match. Six `--prelude` checks with `.lake` moved away: all `"gate": "pass"` (`scratchpad/trk02/prelude-no-lake.log`).
  - Load control: slots tests pass (capacity 2 with 4 real contenders peaks at 2; live owner never reaped; SIGKILLed owner reaped by a waiter; release on exit and SIGTERM; capacity 0 rejected); `TSL_MIN_FREE_GB=100000` refuses the heavy phase (exit 5) with the sweep command; `TSL_CHECK_JOBS=1` serial verified on step 14. `node scripts/check-plan.mjs` exit 0; `node .tasks/tracker.mjs` valid after `--write` (TRACKER left to main per PROTOCOL).
- Evidence: scratchpad `trk02/` (reports, logs); commit on branch `tsl/T-TRK-02-faster-runnable-check`.
- Deviations: (1) project `pure` is named `unit`, and `spawning` defaults to the SAME worker count as `unit` (4, shared pool) instead of 2: vitest forbids different `maxWorkers` in one group and runs groups one after the other, so spawning=2 measured 425 s (> 400 s limit) while one shared pool measured 305 s; vitest also runs a group's projects in NAME order, so `unit` sorts after `spawning` and starts the 196 s `verify.test.ts` first (285 s). `TSL_VITEST_SPAWN_WORKERS` still works (different value = sequential groups). (2) The CHEAP/HEAVY reordering of 40+ steps was dropped: numeric order with vitest last already puts every Lean-free step before vitest, and it keeps the DoD text ("run afterward in numeric order") true, so no CCR. (3) Slot is taken before step 49 (not only around Lake steps). (4) Added touches: `scripts/lib/known-failures.mjs`, `tests/check-pool.test.ts`. (5) Added partial modes `--ratchet-report` and `--vitest-only` (print PARTIAL RUN) to prove the ratchet. (6) The 4 gherkin files stay serial (63 s tail); they cannot overlap the pool (different maxWorkers).
- Open: none filed. Risks: wall time is bounded by `verify.test.ts` (about 196 s alone) and the serial gherkin tail until T-TRK-03; at load 40-50 vitest took 552 s.
- Next: reviewer re-run `pnpm check` in the branch; regenerate TRACKER on main. T-TRK-03 can reuse `scratchpad/trk02/baseline-serial.json`.

### 2026-10-04T19:40Z · claude-rev-trk02 · review → in-progress (changes requested)
- Verdict: CHANGES REQUESTED. Two small, specific findings; everything else below verified. The full `pnpm check` was deliberately NOT run (PROTOCOL §9: only when the outcome is approve); run it once after the fixes.
- Findings (checklist for the implementer):
  - [ ] **F1 ratchet hole: hook errors in a file that also holds a listed failure are invisible.** Probe (real vitest, `--vitest-only`): temporary file with `afterAll(() => { throw })` and one failing test, that test added to the list, run together with `tests/differential/evaluate-decision`: exit 0, "OK". The JSON report carries no trace of the hook error (file `message` is empty, the assertion has one `failureMessages` entry, the hook error exists only in the default-reporter text). The same hook error in a file with no listed failure IS caught (file-level failure), as are import errors, top-level throws, `beforeAll`, `beforeEach` (the test fails), unhandled errors. So the hole is limited to files containing a listed id (today only `evaluate-decision.differential.test.ts`), but it lets a NEW failure pass. Fix suggestion: add a tiny custom vitest reporter (`onTestRunEnd(testModules, unhandledErrors)` writing `testModule.errors()` and per-test error counts next to the JSON) or compare the number of errors per failed test, and fail on any module-level error / extra error; add a test with the probe above. If the owner decides to accept the limitation instead, say so explicitly in the README "Known failures" section.
  - [ ] **F2 partial modes can exit 0.** `node scripts/run-check.mjs --vitest-only ...` prints PARTIAL RUN but exits 0 when green, and `pnpm check --vitest-only` forwards the flag; `--ratchet-report` exits 0 with no PARTIAL banner at all. CI or a script that only looks at the exit code would take a partial run for a green check. Fix suggestion: partial modes exit with a distinct non-zero code (e.g. 3) on success unless `TSL_PARTIAL_OK=1` is set (the new tests and the ratchet proofs set it), and `--ratchet-report` prints the same banner.
  - [ ] (non-blocking, record or fix) nested `pnpm check` while holding a slot with `TSL_SLOTS=1` would wait forever (no re-entrancy guard, no wait timeout); export `TSL_CHECK_SLOT_HELD=<pid>` from the holder and skip acquisition when set, or document it.
  - [ ] (non-blocking, README) rule (d) only follows RELATIVE imports; a test that reaches a spawner through a package alias is not detected: say so.
- Verified by the reviewer (all MEASURED, load noted):
  - Ratchet with real vitest through `--vitest-only` (load 23-26): extra failing test -> exit 1 naming it; `beforeEach` failure -> exit 1 UNEXPECTED; `beforeAll` / `afterAll` throw, import of a missing module, top-level throw -> exit 1 FILE-LEVEL FAILURE; unhandled error outside any test -> exit 1; `it.skip`/`it.todo` -> exit 0 (not failures; accepted); listed id of a passing test -> exit 1 "remove it from tests/known-failures.json"; listed id that did not run -> exit 1 "did not run"; one entry deleted -> exit 1 UNEXPECTED; list emptied -> exit 1 listing the 3. Matching is an exact Map lookup on the full `file > describe > title` id (no prefix/regexp). Gap: F1.
  - Set identity: ORIGINAL config (`git show 12f6082e:vitest.config.ts`, serial, JSON) vs final config twice: 209 files, 6866 assertions each, sorted (file, fullName, status) identical, 3 failures = the 3 listed. Times: original serial 1475 s (load 24-41), final parallel 444 s (load 33-41) and 487 s (load 23 rising to 102). These are above the 400 s limit at load 30-100 (the implementer's 283-343 s were at load 8-50): the 400 s criterion cannot be judged on this machine today; the ratio (3.3x and 3.0x faster than serial under the same load) is the usable number. `TSL_VITEST_SERIAL=1` on the implementer's subset (differential, tsir, check-pool; 1724 tests) 3 times at load 65-75: 3 failures (the listed ones) every time; the implementer's single transient extra failure did NOT reproduce and stays UNEXPLAINED (likely an existing load-flake budget).
  - Classification: new Lean-free file accepted with no list edit; new `spawnSync` file, and a file importing `../packages/translate/test/support/lean-probe.ts`, fail rule (d) naming the file; nonexistent list entry fails rule (a). `isolate:false` risk: grep of the unit project for `process.chdir`, `process.env` writes, `delete process.env`, `vi.stubEnv/stubGlobal`, global writes found one file (`packages/front/test/scope.test.ts` sets `globalThis.none` inside try/finally). Each worker runs its files sequentially, so shared module state is a subset of what the old single serial worker already shared; cross-worker sharing is only the filesystem, and the 3 identical full runs back that. Judged acceptable. Deviation 1 (spawning workers = unit workers, 4) accepted: vitest forbids different maxWorkers in one group and then runs the groups sequentially.
  - Slots (real processes): 4 contenders, capacity 2 -> peak 2, nothing left behind; SIGKILLed owner reaped and the slot re-acquired in 25 ms; a live owner stopped with SIGSTOP (no activity) is never reaped and a contender keeps waiting (there is no heartbeat/time-based reaping at all, so a slow owner is safe); pid reuse: record with live pid and a different process start time is reaped, the right start time is kept. Run-check removed `.reports/tmp/check-<pid>` after every failed run of my probes; slot dir empty afterwards. Deviation 3 (slot before step 49): no test or script invokes a heavy run-check from inside a check (no deadlock found except the capacity-1 re-entrancy case above).
  - Scripts: step 14 injected nondeterminism that appears only on the SECOND process of a fixture (marker-file keyed by module) -> `determinism: difference in fixtures/apps/authorization-service.ts Lean: first differing byte offset 949`, still caught (each fixture keeps two fresh sequential processes; only different fixtures overlap; artifact names differ per fixture). `TsLean` audited once in 51, `TsLean.Examples` in 52: the set of audited libraries is the same as before. Pool code read: fail-fast, input-order failure list, rejection counted as failure.
  - Deviation 2 (no CHEAP/HEAVY reordering): accepted. Numeric order with vitest last keeps the DoD text true; the cost is that a cheap step numbered above a Lake step waits for it, as before. Recorded, no change needed.
  - Not measured by me: the quiet-machine targets (load never below 23), step 14 clean time, the six `--prelude` checks with `.lake` moved away, `TSL_MIN_FREE_GB`, the check-pool exit-2 path (all taken from the implementer's logs; the code paths were read). The full `pnpm check` is still owed on the final tree. `baseline-only: n/a` (not run).
- Evidence: scratchpad `rev/` (par1.json, orig.json, par2.json, probe logs).
- Open: F1, F2. Next: implementer fixes, sets `review`; the next review repeats steps 1-4, the finding-specific probes, and runs the full gate once.
