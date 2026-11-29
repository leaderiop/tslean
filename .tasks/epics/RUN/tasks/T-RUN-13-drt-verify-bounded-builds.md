---
id: T-RUN-13
title: "The drt and verify commands bound their lake builds and clean up on SIGINT/SIGTERM like analyze does"
phase: RUN
lane: smt
status: review
owner: wf2-impl-T-RUN-13
claimed_at: 2026-11-29T11:41:02Z
size: S
priority: normal
depends_on: [T-RUN-09, T-CLAIM-09]
human_gate: null
touches:
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/pipeline/verify.ts"   # §6.3 amendment (T-RUN-13): the build step awaits buildAsync, a bounded lake call is a step failure
  - "packages/cli/src/pipeline/steps.ts"    # §6.3 amendment (T-RUN-13): StepPlan.build may be asynchronous
  - "packages/cli/test/drt.test.ts"
  - "packages/cli/test/verify.test.ts"
  - "docs/cli.md"
kpis: []
adrs: [ADR-EL-015]
evidence: []
ccr: null                     # reserve in the claim commit only if a normative spec text changes (EL-COMP-009 or the verify spec)
decision: [D-07]
findings: [C06.13]
fulfils: []
relates: [T-RUN-09, T-PIPE-09, T-PIPE-11]
---

# T-RUN-13 — The drt and verify commands bound their lake builds and clean up on interrupt

> **Filed 2026-10-11 under PROTOCOL §6.5** from the T-RUN-09 implementation. T-RUN-09 bounded and made interruptible the oracle build of `analyze` only (a JavaScript signal handler never runs while `spawnSync` blocks the event loop, so the build had to become asynchronous; `lean/toolchain.ts` now has `buildAsync`/`versionAsync` with a process-group kill, `pipeline/drt-corpus.ts` has `buildOracleAsync`, `oracle-build.ts` has `installInterruptCleanup`, `removeTree`). `runDrtCommand` (`commands/drt.ts:169`, `buildOracle(processToolchain(resolveLake()), root)`) and `verify` (`commands/verify.ts:741`, `processToolchain(resolveLake())`) still call `lake` synchronously with no bound: a hung `lake build` hangs them, SIGINT during it leaves its `tsl-drt-shards-*` directory and any generated workspace, and a Ctrl-C only works because the terminal signals the whole foreground group.

## Goal
`ts-lean drt` and `ts-lean verify` bound each `lake` call (a default and a flag/env name chosen to match `--oracle-build-timeout` / `TSL_ORACLE_BUILD_TIMEOUT`, or the same ones), report an expired bound as the command's existing toolchain failure (`drt` exit 2 with `oracle build timed out after <N>s`), and on SIGINT/SIGTERM kill the lake they started, remove the directories they created and end with the signal, using the T-RUN-09 pieces (`buildOracleAsync`, `installInterruptCleanup`).

## Why
C06.9 closed `analyze` only. A CI gate (`drt`, `verify --gate`) that hangs on a stuck `lake` is the same defect the issue was filed for, in the commands that run unattended.

## Findings addressed
- C06.13: fully.

## Decision
- D-07 (the Lean toolchain behind the seam): the bound and the kill live in the adapter (`lean/toolchain.ts`), already done; this task only threads them through two commands.

## Read first
`packages/cli/src/commands/drt.ts` (`runDrtCommand`, the shard temp directory at `:261`), `commands/verify.ts` (`:741`), `pipeline/oracle-build.ts` (`installInterruptCleanup`), `pipeline/drt-corpus.ts` (`buildOracleAsync`, `oracleBuildTimeoutSeconds`), the T-RUN-09 handoff.

## Deliverables
- `drt` and `verify` build through the bounded toolchain (`boundedToolchain`) and, where they wait on a build, asynchronously; a handler removes `tsl-drt-shards-*` and generated workspaces on SIGINT/SIGTERM.
- Tests with a fake hanging `lake` (as `oracle-build.test.ts` of T-RUN-09): the expired bound is data (exit 2, the reason), the fake's pid is gone, and a child process sent SIGINT/SIGTERM leaves no directory under its `TMPDIR` and ends with the signal.
- Mutation proof: drop the bound in each command, drop the handler.

## Acceptance criteria
- [x] `pnpm vitest run packages/cli/test/drt.test.ts packages/cli/test/verify.test.ts` exit 0
- [x] each mutation fails a new test
- [x] `node scripts/check-plan.mjs` exit 0

## Out of scope
- `analyze` (T-RUN-09). DRT's own per-case timeouts.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T09:58Z · claude-orchestrator · claimed → todo
- stale-claim released by claude-orchestrator: no branch `tsl/T-RUN-13-*` and none 48 h after claimed_at (PROTOCOL §5); no worktree, no commits to recover.

### 2026-11-29T13:35Z · wf2-impl-T-RUN-13 · in-progress → review
- Did:
  - `drt` (`commands/drt.ts`): builds through `buildOracleAsync(boundedToolchain(t), root, { signal })`. New flag `--oracle-build-timeout <seconds>` and env `TSL_ORACLE_BUILD_TIMEOUT`, the same names as `analyze`. An invalid env value is exit 2. An expired bound is exit 2 with `drt: oracle build timed out after <N>s`. `installInterruptCleanup()` is installed for the whole run. On SIGINT/SIGTERM it kills the lake (through the signal), SIGKILLs the `--jobs` shard processes and removes `tsl-drt-shards-*`. The `finally` now uses `removeTree`.
  - `verify` (`commands/verify.ts`): new flag `--lake-timeout <seconds>`, env `TSL_LAKE_TIMEOUT`, default `LAKE_TIMEOUT_SECONDS` = `ORACLE_BUILD_TIMEOUT_SECONDS` (1800). The parse is `parseOracleBuildTimeout`'s. A new name because verify's bound covers every lake call (build, audit, introspection), not an oracle build; the Goal allows "a flag/env name chosen to match". The toolchain is `boundedToolchain(t)`, and the version check is `checkToolchainVersionAsync` with the guard's signal. A version-check timeout is the existing toolchain failure: exit 2, `verify: lake env lean --version timed out after <N>s (the lake it started was killed)`, no report. A `lake build` timeout fails the build step (`lake build <targets> timed out after <N>s (...)`): the report is written and the exit is 1, as for any failing build. A guard is installed for the run. It tracks the outermost directory that `--project`'s workspace creates (only when this run creates it; a reused `--workspace` is kept).
  - `pipeline/verify.ts`: the build step awaits `tc.buildAsync` when the adapter has one (recorded adapters still go through `build`). A `LeanToolchainError` from a build is a step failure (`lakeCallProblem`), never a crash; before this, a timed-out build threw out of verify. An aborted signal rethrows. `introspect` throwing a `LeanToolchainError` (a bounded elaborate) is an introspection failure. `runVerifyPipeline` deps gain an optional `signal`.
  - `pipeline/steps.ts`: `StepPlan.build` may return a Promise; `runSteps` awaits it.
  - `docs/cli.md`: a "Bounds and interrupts (verify, drt)" paragraph under the toolchain section.
- Deviations (for the reviewer):
  1. Scope amendment (§6.3): added `packages/cli/src/pipeline/verify.ts` and `packages/cli/src/pipeline/steps.ts` to `touches`. `runSteps` called `plan.build` synchronously, so verify's build could not be asynchronous without them, and without that a SIGINT handler cannot run while lake builds: the bounded sync adapter runs lake `detached`, so the terminal's Ctrl-C would not even reach it. Before the amendment I checked that no open task touches these two files: no V8 or §3.4 conflict, and `check-plan` stays valid.
  2. verify's kernel audit and theorem introspection (`elaborate`) stay synchronous, but bounded: `LeanToolchain.elaborate` has no async form and `lean/toolchain.ts` is outside touches. Deliverables ask for asynchrony "where they wait on a build". A signal during them is handled when they return (at the latest at the bound). This is documented in docs/cli.md.
  3. Interrupt cleanup of the DRT oracle processes and workers inside a shard is DRT's own (out of scope). The shard processes are SIGKILLed; their oracles end on stdin EOF.
- Acceptance:
  - `pnpm vitest run packages/cli/test/drt.test.ts packages/cli/test/verify.test.ts` → exit 0, 2 files, 57 passed (load 16.5)
  - mutations (script `mutate-T-RUN-13.py`, each run with `-t T-RUN-13` on the file; every mutant killed):
    - M1 drt, bound dropped (`processToolchain(resolveLake())`): 2 failed (the bound test hits the 120 s vitest timeout; the env test fails).
    - M2 drt, handler dropped (no-op guard): 3 failed (SIGINT, SIGTERM: the lake survives; shards: the directory is left).
    - M3 drt, `guard.track(tmp)` dropped: 1 failed (shards).
    - M4 verify, bound dropped: 2 failed (the build-timeout test and the version-timeout test).
    - M5 verify, handler dropped: 3 failed (SIGINT, SIGTERM, keep-workspace).
    - M6 verify, synchronous build (`true ? tc.build`): 3 failed (no signal handled while spawnSync blocks: 60 s hung).
    - M7 verify, workspace not tracked: 2 failed (SIGINT, SIGTERM: the workspace is left in TMPDIR).
    - Red before the fix: the first run of the new drt tests against the old code hung the whole vitest worker (spawnSync with no bound), killed by `timeout 500`.
  - `node scripts/check-plan.mjs` → exit 0, 520 tasks valid (2 warnings: stale trackers, expected on a branch)
- Cheap gates:
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok")
  - generators: none of their inputs change (no TSIR, Lean, proof or report-format change). The corpus digest test in `verify.test.ts` passes, so the report is byte-identical.
  - affected vitest files: `drt.test.ts verify.test.ts pipeline.test.ts lean-scenarios.test.ts cast-assumption-report.test.ts drt-gate.test.ts oracle-build.test.ts` → 6 passed. `drt-gate.test.ts` failed in that run: its `beforeAll` `lake build tsl-oracle` hit a clang crash (exit 135) at load 25, while `verify.test.ts` built Lean in the same `.lake` in parallel. Re-run alone it passed (34 passed, load 20.7). It uses the unchanged sync `buildOracle`, so the failure is not from this diff.
  - `git diff --stat main...HEAD`: 8 files, all in touches (with the amendment); no tracker edits on the branch.
  - Full `pnpm check`: not required by §7 (no scripts/**, package.json, lockfile, lakefile, lean-toolchain or schema.ts change), and not run. baseline-only: not measured (the reviewer's run).
- Filed (§6.5, a plan commit on main 9d4cdc34): **T-RUN-14** / finding C06.14. `parseOracleBuildTimeout` accepts any positive number, and the async adapter passes `timeoutMs` to `setTimeout`, which Node sets to 1 ms above 2^31 - 1 ms. So `--oracle-build-timeout 3000000` (analyze, drt) or `--lake-timeout 3000000` (verify) kills every lake call at once. Found because a first "drop the bound" mutant (`1e9` s) killed the fake lake at once. T-RUN-14 depends on T-RUN-13 and is in T-RUN-EXIT's depends_on.
- Open: none for this task. Next: T-RUN-14.
