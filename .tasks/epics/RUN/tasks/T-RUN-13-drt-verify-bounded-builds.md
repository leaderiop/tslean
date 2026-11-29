---
id: T-RUN-13
title: "The drt and verify commands bound their lake builds and clean up on SIGINT/SIGTERM like analyze does"
phase: RUN
lane: smt
status: in-progress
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
- [ ] `pnpm vitest run packages/cli/test/drt.test.ts packages/cli/test/verify.test.ts` exit 0
- [ ] each mutation fails a new test
- [ ] `node scripts/check-plan.mjs` exit 0

## Out of scope
- `analyze` (T-RUN-09). DRT's own per-case timeouts.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T09:58Z · claude-orchestrator · claimed → todo
- stale-claim released by claude-orchestrator: no branch `tsl/T-RUN-13-*` and none 48 h after claimed_at (PROTOCOL §5); no worktree, no commits to recover.
