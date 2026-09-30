---
id: T-PS-14
title: "TSL-E5 soft-KPI miss: the seeded-bug bench median is 1.35 s against the < 1 s target"
phase: PS
lane: smt
status: review
owner: omp-smt-2
claimed_at: 2026-09-30T01:41:00Z
size: S
priority: normal
depends_on: [T-PS-11]
human_gate: null
touches:
  - "packages/smt/src/solve.ts"
  - "packages/smt/src/check.ts"
  - "packages/smt/src/reify.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/smt/test/**"
  - "packages/cli/test/**"
kpis: [TSL-E5]
adrs: [ADR-EL-015]
evidence: []
ccr: null
---

# T-PS-14 — TSL-E5 soft-KPI miss (bench median above 1 s)

> **Status:** `todo` · **Size:** S · **Lane:** smt · **Priority:** normal
> **Found by:** T-PS-11 (measured) and its review (omp-reviewer, 2026-09-30). KPI-GATES: "a missed soft row is recorded with a remediation task".

## Goal

`pnpm ts-lean analyze --bench` reports a median time from false property to replay-confirmed counterexample below 1 s on the seeded-bug set, or the exit report records the measured median and why the target is not reachable.

## Why

Before T-PS-11 the bench "confirmed" its seeded bugs without executing them (the runner reported the import failure of a non-existent `bench.ts` as a throw), so its median measured the solver alone. With real replay (a fresh worker thread per attempt, plus the solver's tier and localization calls) T-PS-11 measured 1.35 s; the review re-measured 1222 / 1213 / 1185 ms (4/4 REFUTED, main after the T-PS-11 merge). TSL-E5 is a soft row of the PS gate (median < 1 s).

## Instructions

1. Profile one bench entry: solver calls (tiers, localization re-runs at depths 1…N−1), Z3 initialization per `runCheck` (`init()` and a new `Context` per call), worker start-up and module import in `runTs`.
2. Remove the avoidable costs (reuse one Z3 API instance across calls; skip localization when the model's loops never iterate; reuse a warm worker per module for replay attempts) without weakening any gate or timeout.
3. Record the before/after median with the command and commit.

## Acceptance criteria

- [x] bench median < 1 s, or the measured value and the remaining cost breakdown recorded for the PS exit report
- [x] 4/4 seeded bugs still REFUTED by real replay
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30T04:40Z · omp-smt-2 · claimed → review
- **Stacked on `tsl/T-PS-15-smt-precision`** (review): merge T-PS-15 first. This task's own diff is `packages/smt/src/check.ts` + `packages/smt/test/check-isolation.test.ts` only (`git diff --stat tsl/T-PS-15-smt-precision...HEAD`). **`packages/drt/src/tsrunner.ts` is NOT touched** (DRT agent: no coordination needed); replay still starts a fresh worker per attempt and executes the real module.
- Profile (one bench entry, load ≈ 60, before): `solveQueries` ≈ 1.6 s, `runTs` ≈ 45 ms. Each bench entry runs ≈ 6 solver checks (spec and no-fail: havoc tier, exact tier, localization at depth 1), and every `runCheck` paid `init()` (a new WebAssembly instance, ≈ 60 ms), its check (≈ 70 ms, mostly thread start), and `killThreads` (≈ 100 ms: it polls every 100 ms). The solving itself is a few ms.
- Did: `runCheck` shares one z3-solver instance across checks made close together; **every check still builds its own `Context` (Z3_mk_context_rc) and `Solver`** — no declaration, assertion or model crosses checks; z3-solver's module-level mutex serializes checks. The instance is terminated after 250 ms idle (so the CLI still exits: measured, the bench process exits normally), and **retired** once Z3 reports ≥ 512 MiB allocated or after 48 checks. The retirement is not optional: the high-level API never deletes a context (measured `get_estimated_alloc_size` +8.4 MB per bench-sized check), and without it the first `pnpm check` aborted in the differential harness with "Cannot enlarge memory arrays to size 2153168896 bytes (OOM)" and hung (killed; no gate or timeout touched). Also fixed on the way: `killThreads` ran only on the success path (a throwing `fromString` leaked the threads); release is in `finally` now. No caching of results: nothing that could confirm a stale answer exists (models are recomputed per check, replay per counterexample).
- Isolation proof (`packages/smt/test/check-isolation.test.ts`, 6 tests): same constant name redeclared with another sort; unsat script then a sat one with the same names; datatype/function redeclared three times; 12 concurrent checks answer as sequential; a parse error does not poison the instance; 110 sequential + 110 concurrent checks across retirements (no OOM). Mutation check: with one context+solver reused across checks, 5/5 of the first tests fail.
- Measurement (TSL-E5), `pnpm ts-lean analyze --bench` interleaved 7× before (T-PS-15 tip 8e9ded2 + handoff) / after (this branch), load recorded per run (1-min avg 15–34, unrelated processes):
  - before: medians 1214, 1226, 1233, 1203, 1693, 1273, 1746 ms → **median 1233 ms** (range 1203–1746); every entry 1170–1792 ms.
  - after: medians 97, 87, 97, 179, 97, 156, 90 ms → **median 97 ms** (range 87–179); first entry 261–302 ms (it pays the instance start), others 74–179 ms.
  - 4/4 REFUTED by real replay in every run (14/14 runs). Command: `for i in 1..7: for W in tsl-T-PS-15 tsl-T-PS-14: (cd ../$W && pnpm -s ts-lean analyze --bench --out <scratch>/b-$W.json)` with `sysctl -n vm.loadavg` before each.
  - **TSL-E5 soft target (< 1 s) met**, with a 10× margin, without weakening replay, gates or timeouts (the solver timeout and the 4× wall-clock race in solve.ts are unchanged).
- Acceptance: `pnpm vitest run packages/smt/test/check-isolation.test.ts` → 6 passed · `pnpm vitest run packages/cli/test/smt-differential.test.ts packages/smt` → 11 files / 167 passed · `pnpm vitest run packages/cli/test/analyze.test.ts` (in pnpm check) → bench pinned 4/4 · `pnpm tsc -p packages/tsconfig.json` → 0 · `check-plan` → OK · `pnpm check` → **exit 0** (142 files / 4035 tests; load 20.8 → 17.3; the earlier run that hit the OOM is described above).
- Not done (not needed for the target): skipping localization when loops never iterate, a warm replay worker (isolation of module state would have to be proven; the runner is 45 ms of the remaining ≈ 90 ms), solving only the `spec` query in the bench.
