---
id: T-M0-21
title: "Harden the test suite against load: memoize corpus extraction, budget-independent SMT determinism test"
phase: M0
lane: process
status: claimed
owner: omp-process-21
claimed_at: 2026-09-29T08:29Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/test/lower-module.test.ts"
  - "packages/front/test/lower-gen.test.ts"
  - "packages/front/test/corpus-accounting.test.ts"
  - "packages/smt/test/inputs.test.ts"
  - "packages/cli/test/analyze.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-M0-21 — Harden the test suite against load

> **Status:** `todo` · **Size:** M · **Lane:** process · **Priority:** normal
> **Depends on:** —
> **Unblocks:** trustworthy first-try `pnpm check` for every task branch

## Problem

Under parallel-agent load (load average 60–260) `pnpm check` fails on 5 s vitest timeouts and passes on retry. Evidence (T-P2-08/14/11a/03a/11b reviews, 2026-09-28/29):

- `packages/front/test/lower-module.test.ts` ("TsirProgram validates against the tsir schema") takes 5.6–7.6 s alone at load ≈ 90; a CPU-only estimate for one full-corpus `extractProgram` is 3.5–4 s, so the suite is intrinsically close to the 5 s limit.
- `lower-gen.test.ts` (ledger-service corpus parity) 6.2 s alone, 12.8 s at load 145; `corpus-accounting.test.ts` 8 s; `packages/cli/test/analyze.test.ts` and some `features/*.steps.test.ts` also time out under load.
- `packages/smt/test/inputs.test.ts` "is deterministic: two runs produce identical inputs" failed once (4 vs 5 inputs): a wall-clock solver budget makes the test time-dependent. That is a test defect independent of load.

## Decision

Fix the causes; do not loosen the global timeout, any gate or any lint:

1. Memoize the full-corpus `extractProgram` result across the front tests (one extraction per test file, or a shared fixture module) instead of re-extracting per test.
2. Make the SMT determinism test independent of wall-clock budget (fixed iteration/step budget, or a deterministic solver limit), and prove it by running under artificial CPU starvation.
3. Where a test legitimately does heavy work, set an explicit per-test timeout in that file with a comment stating the measured cost; the global `testTimeout` stays 5 s.

## Acceptance criteria

- [ ] each named test passes alone with `--testTimeout=5000` at load < 4 with ≥ 2× headroom (record timings before/after)
- [ ] the SMT determinism test passes 50 consecutive runs, including 10 under `nice`-starved CPU contention
- [ ] `git diff` shows no change to the global timeout, to any gate script, or to any lint
- [ ] `pnpm check` exits 0

## Out of scope

- Killing or throttling other projects' processes; parallelism policy for agents.

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
