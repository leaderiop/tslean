---
id: T-TRK-02
title: "Make `pnpm check` faster and runnable to the end: parallel vitest projects, a strict known-failures ratchet, pooled steps, a load cap"
phase: TRK
lane: process
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-PIPE-06]
human_gate: null
touches:
  - "vitest.config.ts"
  - "scripts/run-check.mjs"
  - "scripts/check-determinism.mjs"
  - "scripts/gen-loop-examples.mjs"
  - "scripts/check-steps/51-lake-tslean-tests.mjs"
  - "scripts/check-steps/52-lake-tslean-examples.mjs"
  - "scripts/check-steps/README.md"
  - "scripts/lib/check-slots.mjs"
  - "scripts/lib/check-pool.mjs"
  - "tests/known-failures.json"
  - "tests/check-slots.test.ts"
  - "tests/run-check-known-failures.test.ts"
  - "packages/cli/test/verify.test.ts"
  - "packages/cli/test/axiom-audit.test.ts"
  - "packages/translate/test/oracle.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01, D-11]
findings: [T3, T4]
fulfils: []
relates: [T-TRK-01]
---

# T-TRK-02 — Make `pnpm check` faster and runnable to the end

## Goal
After this task `pnpm check` reaches its last step on `main` and on every task branch, and it does so in a fraction of today's 14 to 18 minutes:
- `exit 0` means "no unexpected failure, and every known failure is still failing for its stated reason". The three environment failures of `tests/differential/evaluate-decision.differential.test.ts` no longer abort the run before check-steps 49–82.
- The Lean-free vitest files run in parallel; the process-spawning files run with limited concurrency; the fixed waits and the duplicated gates are gone; every step prints its duration; machine-wide load is capped.

## Why
All numbers below are **measurements on a shared, loaded machine** (load average 7–80 on 12 cores, 9 agent sessions) unless marked ESTIMATE. They come from three expert reports of 2026-10-04: `PERF-vitest.md`, `PERF-steps.md`, `PERF-process.md` (scratchpad of the filing session; the figures are copied here so the task stands alone).

- **T3, `pnpm check` cannot finish.** `tests/differential/evaluate-decision.differential.test.ts` fails 3 tests on `main` (`TypeError: fiber.succeedWith is not a function`): the sibling `../qadi` resolves `effect@4.0.0`, this repo `4.0.0-rc.117`. The owner decided **not** to touch `../qadi`. `scripts/run-check.mjs:224` runs `pnpm vitest run` through `run()`, which exits on the first non-zero status, so check-steps 49–82 (typecheck, front-hygiene, goldens, corpus, every Lake gate, DRT, scenarios, seam) never run. PERF-process counted **23 of 23 reviews** with `pnpm check` exit 1 and only the 3 baseline tests failing; every implementer and reviewer then runs `scripts/check-steps/49..82` by hand, so PROTOCOL §7 ("`pnpm check` exits 0") and §9.4 ("main must stay green") are waived silently and the real gate is an unrecorded manual procedure. T-SRC-03 hit a `70-front-hygiene` failure only because someone ran the steps by hand.
- **T4, `pnpm check` is slow and oversubscribes the machine.**
  - Vitest is more than 80% of the chain: 952 s serial (201 files, 6449 tests; sum of file durations 889 s), 837 s and 1066 s in two other loaded runs. The non-vitest part is cheap: about 94 s (fixtures, static gates) plus about 108 s (check-steps), serial.
  - The 56 files that spawn lake/lean/CLI/tsl-oracle take 714 s (80%); the 145 pure-TS files take 175 s. The top 10 files are 75% of file time. `fileParallelism: false` (`vitest.config.ts:11`) leaves the machine at about one core for work that is mostly child-process wall time (all Lean calls are `spawnSync`/`execFileSync`).
  - Measured with file parallelism on, `isolate: false`, `pool: "threads"`: light files 157 s serial vs 86 s parallel; heavy files 714 s serial vs 208 s at 4 workers; all files 364 s (3 workers), 268 s and 246 s (6 workers, two runs), 320 s (10 workers, oversubscribed, not better). Same 3 baseline failures every time, 5 parallel runs, no order dependence seen. All parallel timings were taken at load 20–70, so they are pessimistic upper bounds. Floor with file-level parallelism: about 3–5 min, because `verify.test.ts` alone is 282 s serial.
  - Duplicated or wasted work: `verify.test.ts:66-76` runs `verify --gate` on the corpus twice (one gate = 24 s warm, about 18 s of it audit/kernel replay, which steps 49/72/74–78 already do); `oracle.test.ts` waits a fixed 20 s on every divergent request (lines 322, 366, 451) though the Node side gives up at 3 s (about 100 s of pure waiting, ESTIMATE from reading the code); step 53 sleeps 4 x 5 s sequentially (`scripts/gen-loop-examples.mjs:154-190`, step 20.9 s); step 14 is 47 fixtures x 4 sequential spawns (26.6 s clean, 44 s loaded); the 46 `check(...)` steps take 30.6 s serial vs 13.9 s with a pool of 4; `TsLean` is kernel-audited twice (`51-lake-tslean-tests.mjs:11` and `52-lake-tslean-examples.mjs:24`, 6.1 s).
  - The comment at `scripts/run-check.mjs:10-13` says the `--prelude` checks need `lake build EffectLean` first. Verified false: with `.lake` moved away all six `--prelude` checks returned `"gate": "pass"` (the prelude is text concatenation, `src/cli.ts:174-178`). The stale ordering constraint blocks pooling.
  - Load causes flakes and ENOSPC, not only slowness: at least 5 of 23 reviews adjudicated a load flake (T-CHK-01, T-SRC-02, T-REF-01, T-BUG-06, T-BUG-01), one an ENOSPC from vitest temp dirs; an earlier vitest run left about 31 GB of stale directories in `/var/folders`.

## Findings addressed
- **T3, fully:** a strict known-failures ratchet makes `pnpm check` run to the end, and an unexpected failure (or a listed test that now passes) still fails it.
- **T4, fully:** the vitest, step and test-level fixes below, the load cap, the disk guard and the per-worktree TMPDIR.

## Decision
- **D-01** (federation): this is a plan-tooling task of the TRK epic and it must keep the two roots validating; it adds no rule and changes no `.plan` process text (see Out of scope).
- **D-11** (regenerated artifacts): `packages/cli/test/verify.test.ts` is the staleness gate of `packages/cli/test/golden/corpus.report.digest.json`. Deliverable 2 keeps that gate exactly as strong (the digest assertion stays; the generator command in D-11 still works).

## Read first
- `vitest.config.ts` (all); `scripts/run-check.mjs` (all; `run()` and the exit at `:224`; header comment `:10-13`); `scripts/check-steps/README.md`.
- `packages/cli/test/verify.test.ts:66-76` (corpus test) and `:141-295` (scratch-proof tests); `packages/translate/test/oracle.test.ts:315-409, 440-590`; `packages/drt/test/run.test.ts:184` (the retry-with-a-longer-budget test and `timeoutMs: 5000`, the pattern to copy; this file is **not** edited).
- `scripts/gen-loop-examples.mjs:154-190`; `scripts/check-determinism.mjs:229-231` (why two fresh processes per fixture are essential) and `:308`; `scripts/check-steps/14-determinism.mjs`, `51-…`, `52-…`.
- `packages/cli/test/axiom-audit.test.ts:378` ("the repository's TsLean library passes").
- `.plan/PROTOCOL.md` §6 step 5, §7, §9.4; `.tasks/decisions/D-11-regenerated-artifacts.md`.
- Prototype of the slot semaphore: `perfsteps-mine/slot.mjs` in the filing session's scratchpad (about 30 lines; copy the idea, not the race: see Pitfalls).

## Deliverables
1. **Vitest projects** (`vitest.config.ts`). Replace the single serial config with `test.projects` (vitest 5.0.1), keeping `isolate: false` and `pool: "threads"` everywhere:
   - **`gherkin`**: `features/**/*.steps.test.ts` with exactly today's settings (`fileParallelism: false`, `tags`, the `gherkinWatchTriggers` plugin). Scenario isolation still comes from `WorldLive`, not module isolation.
   - **`pure`**: the Lean-free files (about 145) with `fileParallelism: true` and `maxWorkers` from `TSL_VITEST_WORKERS` (default `4`, accepted range 4–6; larger values are clamped).
   - **`spawning`**: the 56 files that spawn lake/lean/CLI/tsl-oracle, with limited concurrency (`maxWorkers` from `TSL_VITEST_SPAWN_WORKERS`, default `2`).
   - The split is an explicit list, not a heuristic: a committed array of the spawning files plus a test that fails if a file under the include globs matches neither project, or both (a new test file must be classified).
   - **Serial escape hatch:** `TSL_VITEST_SERIAL=1` makes every project `fileParallelism: false` (the current behaviour), for debugging an order-dependent file. Documented in the README of deliverable 7.
2. **`packages/cli/test/verify.test.ts`.** Remove the duplicate `verify --gate` of the corpus test (`:66-76`): the determinism assertion is kept, but the second run is the cheapest that still proves byte-identical reports (for example `verify --gate` once plus one rerun that skips the audit/kernel replay if `verify` can do so without a source change; if a source change is unavoidable it goes in a follow-up, not here: see Out of scope). Remove the audit/replay duplication with the check-steps: the scratch-proof tests that only need the build verdict stop paying for the `TsLeanCorpus`/`TsLeanProofs` audits they do not exercise, and `axiom-audit.test.ts:378` ("the repository's TsLean library passes") is dropped because steps 51/52 audit that exact tree (keep the synthetic-bypass tests). The corpus digest golden assertion stays.
3. **`packages/translate/test/oracle.test.ts`.** Shorten the fixed 20 s waits (`:322`, `:366`, `:451`) to about 5 s, with one retry at the longer budget on a timeout, as `packages/drt/test/run.test.ts:184` does. An "agree" case must never be turned into a timeout verdict by the shorter budget: the retry applies only to the first attempt, and a second timeout on an agree case fails the test. Divergent cases keep treating a timeout as the expected outcome. The `lake build tsl-oracle` in `beforeAll` and the 300 s test limits stay.
4. **Scripts.**
   - `scripts/gen-loop-examples.mjs`: run the four divergence children (`DIVERGENCE_CHECKS`) concurrently with `spawn`; keep the 5 s kill timeout and the "started"/no-"ok"/no-status assertions per child.
   - `scripts/check-determinism.mjs` (step 14): process the 47 fixtures through a pool (default 4, from `TSL_CHECK_JOBS`), keeping two fresh processes per fixture and per pass.
   - `scripts/run-check.mjs`: run the `check(...)` steps through a pool (default 4) after deleting the stale comment at `:10-13`. Verify the claim by running the six `--prelude` checks with `.lake` removed (as the expert did) and record the result in the handoff. Keep the first-failure fail-fast: the pool stops launching, lets running children finish, and prints the failing step's output in order.
   - `scripts/check-steps/51-lake-tslean-tests.mjs` / `52-lake-tslean-examples.mjs`: audit `TsLean` once (drop the duplicate). The summary line for `TsLean` is still printed once. The module files and titles stay (DoD-table traceability, `check-dod-table.mjs`).
   - `scripts/lib/check-pool.mjs`: the small bounded-concurrency pool used by the three call sites above (no new dependency).
5. **Known-failures ratchet and ordering** (`scripts/run-check.mjs`, `tests/known-failures.json`).
   - `tests/known-failures.json` is a list of `{ id, reason, owner, retiredBy }`, where `id` is the full vitest test id (file + full name). It starts with the 3 `evaluate-decision.differential` tests (reason: `../qadi` resolves `effect@4.0.0`, this repo `rc.117`; owner: the human owner; `retiredBy`: the task or decision that removes the sibling mismatch). `../qadi` is **not** modified.
   - `run-check` runs vitest with the JSON reporter and compares: a failing id that is not listed fails the check (printed with its error); a listed id that **passes** also fails the check ("remove it from `tests/known-failures.json`"), so the list only shrinks; a listed id that is missing from the run (renamed or deleted) fails too. A listed id that still fails is reported as `KNOWN-FAILURE <id>` on every run so the debt stays visible. After a green ratchet, the run **continues** with check-steps 49–82.
   - **Order:** cheap gates first (static pre-checks, check-steps 10–14 and the fast 60/70–79/82 modules), the long vitest **last**. Do not rename or renumber any step module (`check-dod-table.mjs`).
   - **Durations:** every step prints `STEP <name> <ms>` as it ends and a sorted summary table at the end of the run, including on failure.
6. **Load control** (`scripts/lib/check-slots.mjs`, `scripts/run-check.mjs`).
   - `TSL_CHECK_JOBS`: the in-process concurrency cap of the pools of deliverable 4 (default `min(4, cores/3)`; `1` restores serial behaviour).
   - A machine-wide `mkdir`-based counting semaphore (slot directories under `${TSL_SLOT_DIR:-<os tmpdir>/tsl-check-slots}`, capacity `TSL_SLOTS`, default `floor(cores / 4)`, at least 1) taken by `run-check` for its heavy phases (the vitest run and the Lake group). Each slot records its owner (`pid`, host, start time, task/worktree path). Stale-owner reaping: a slot whose owner pid is dead on this host is reaped; the reaper must claim it atomically (rename to a unique name, re-check, then remove) and must never remove a slot whose owner is alive or unreadable. Released on exit and on SIGINT/SIGTERM.
   - **Free-disk guard:** `run-check` refuses to start a heavy phase with less than `TSL_MIN_FREE_GB` (default 5) free on the temp volume, with a message naming the stale-directory sweep.
   - **Per-worktree TMPDIR:** `run-check` sets `TMPDIR` for every child to `<worktree>/.reports/tmp/check-<pid>` (the `.reports/tmp/` path is already git-ignored) and removes it at the end of the run, green or red. Vitest temp dirs (`tsl-scenario-*`, `tsl-verify-*`, axiom-audit scratch) are then removed with it. `el-check-*` dirs are unaffected.
7. **Docs.** A short "Knobs" section in `scripts/check-steps/README.md`: `TSL_VITEST_SERIAL`, `TSL_VITEST_WORKERS`, `TSL_VITEST_SPAWN_WORKERS`, `TSL_CHECK_JOBS`, `TSL_SLOTS`, `TSL_SLOT_DIR`, `TSL_MIN_FREE_GB`, the known-failures file and how a failure leaves it, and the `STEP` line format. Do not edit `.plan/PROTOCOL.md` or `.tasks/README.md` (T-TRK-01 owns them).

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
1. Branch off `main` and record the baseline in the handoff: a serial vitest JSON report (`TSL_VITEST_SERIAL=1`, JSON reporter) and the per-step times of a full run. All later comparisons use that report.
2. Deliverable 5 first (it makes every later run complete). Land the ratchet with the 3 known failures and prove: an unlisted failing test fails the check; removing one id from the list fails it; a listed test made to pass (temporarily) fails it with the "remove it from the list" message.
3. Deliverable 4 (pools, concurrent children, duplicate audit, stale comment). After each, prove the same pass/fail with a mutation (see Acceptance).
4. Deliverable 1 (projects). Classify the files, add the classification test, then run the full suite in the parallel mode three times and once with `TSL_VITEST_SERIAL=1`.
5. Deliverables 2 and 3 (test-side dedup and waits), each with its mutation proof.
6. Deliverable 6 (slots, disk guard, TMPDIR). Test the semaphore with real child processes (capacity 2, four contenders, a slot owned by a dead pid is reaped, a slot owned by a live pid is **not**).
7. Deliverable 7, then regenerate the trackers (`node scripts/check-plan.mjs --write` if T-TRK-01 has merged, else `node .tasks/tracker.mjs --write`).

## Tests replaced (deleted / moved)
- **New at the interface:** `tests/check-slots.test.ts` (capacity, owner record, stale reaping, no removal of a live owner, release on exit); `tests/run-check-known-failures.test.ts` (unexpected failure fails; listed-but-passing fails; listed-but-missing fails; still-failing listed test is reported and does not fail); the project-classification test of deliverable 1 (every test file is in exactly one project).
- **Deleted (waste once the duplicates are gone):** the second `verify --gate` of the corpus test; `axiom-audit.test.ts` "the repository's TsLean library passes" (steps 51/52 audit that tree); the repeated audit of `TsLeanCorpus`/`TsLeanProofs` in the scratch-proof `verify` tests that do not exercise it.
- **Kept unchanged (regression guards):** the byte-determinism assertion of the corpus test; the digest golden assertion; every synthetic-bypass test in `axiom-audit.test.ts`; the `lean-toolchain.test.ts` seam test; `packages/drt/test/run.test.ts` entirely; all Gherkin steps files.

## Acceptance criteria
- [ ] Pass/fail **set** identical to the serial run over 3 repeated parallel runs: `vitest run --reporter=json` in the parallel mode (3 times) and with `TSL_VITEST_SERIAL=1` (once); the sorted `(file, fullName, status)` sets are identical, and the only failures are the 3 listed tests. Wall time is reported against the measured baseline (serial 952 s; parallel 246–268 s at 6 workers, measured at load 20–70). **Target:** at most 300 s on the same loaded machine, and below 200 s at load under 10 (ESTIMATE, not yet measured quiet). A run slower than 400 s fails the criterion.
- [ ] `pnpm check` reaches the last step and exits 0 with exactly the 3 `KNOWN-FAILURE` lines; check-steps 49–82 run in that same invocation (the output contains `STEP 82-lean-seam`).
- [ ] Ratchet strictness: (a) make one extra test fail (mutation) → `pnpm check` exits 1 and names it; (b) make a listed test pass or delete its id from the run → exit 1; (c) empty the list → exit 1 listing the 3 tests. All three reverted before the commit.
- [ ] Corpus gate mutation (deliverable 2): break one proof in `proof/TsLeanProofs` and, separately, seed an axiom in `lean/TsLeanCorpus`; the **same** set of tests that failed before the change (`verify.test.ts` corpus and scratch-proof tests, `axiom-audit` bypass tests) fail after it. Record both lists in the handoff.
- [ ] Oracle waits (deliverable 3): `oracle.test.ts` passes 5 times in a row, at least twice at load above 10 (record `uptime`); its wall time is below 90 s (from 148.3 s); a mutation that makes one "agree" case time out fails the test (the retry does not hide it).
- [ ] Scripts (deliverable 4): `node scripts/gen-loop-examples.mjs --check` takes at most 8 s (from 20.9 s) and fails when `forever(1)` is mutated to return; step 14 takes at most 12 s clean (from 26.6 s) and exits 1 when `Math.random()` is injected into one emitted file; the pooled `check(...)` steps produce the same exit codes as the serial loop; `rg -n "check-lean-axioms|\"TsLean\"" scripts/check-steps/51-* scripts/check-steps/52-*` shows `TsLean` audited exactly once across the two modules.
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
- **Shared files.** This task is ordered after every open `.tasks` task that touches `verify.test.ts`, `oracle.test.ts` or `gen-loop-examples.mjs` (V8). The single edge `depends_on: [T-PIPE-06]` covers all of them transitively (T-VAL-05, T-RUN-01, T-PIPE-04, T-CLAIM-02, T-OUT-01, T-OUT-02 are in its closure); no other open task touches the other files of this task. It deliberately waits for the current wave and nothing waits for it except T-TRK-EXIT. If an edge looks wrong when you claim, raise it under PROTOCOL §10; do not drop it.
- **Do not edit `../qadi`** to make the 3 tests pass; the owner decided against it. The list entry is the interim record.

## Out of scope
- Protocol changes: tiered checks (`--tier 0|1|2`), the landing script and queue, the sentinel, the ledger keyed by tree hash, lock-script hygiene, concurrency limits on agents (PERF-process R2, R3, R5, R6). Those change `.plan/PROTOCOL.md` and need a decision record.
- The `.lake` clone recipe for new worktrees (`cp -Rc` from a quiescent warm `.lake`: 0.25 s, build 0.16 s no-op instead of 69 s / 300 CPU-s cold). Documented only, no script, no repo change.
- The multi-library single-pass audit in `packages/cli/src/lean/audit.ts` and `scripts/check-lean-axioms.mjs` (ESTIMATE 15–20 s of the about 33 s audit time; medium risk because it backs `ts-lean verify`). Candidate follow-up.
- `isolate: true` and `vitest --shard` (not measured on this suite; sharding on one machine only adds start-up cost).
- Sharing one built Lake workspace per file in `features/ts_lean_verify`, `cross-module-ref` and the census test (ESTIMATE 30–60 s, medium effort), and running `verify.test.ts` against recorded toolchain answers (PERF-steps D7, about 88 s, needs design work). Follow-up candidates.
- A content-addressed cache of the legacy `check` runs (PERF-steps R6).
- Editing `../qadi` or pinning its `effect` version.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
