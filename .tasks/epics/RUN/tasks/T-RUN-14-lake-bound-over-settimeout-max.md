---
id: T-RUN-14
title: "A lake bound above setTimeout's maximum is refused or clamped, not turned into a 1 ms kill"
phase: RUN
lane: smt
status: done
owner: wf3-impl-T-RUN-14
claimed_at: 2026-11-29T14:31:53Z
size: S
priority: normal
depends_on: [T-RUN-13]
human_gate: null
touches:
  - "packages/cli/src/lean/toolchain.ts"
  - "packages/cli/src/pipeline/drt-corpus.ts"
  - "packages/cli/test/oracle-build.test.ts"
  - "docs/cli.md"
kpis: []
adrs: [ADR-EL-015]
evidence: []
ccr: null
decision: [D-07]
findings: [C06.14]
fulfils: []
relates: [T-RUN-09, T-RUN-13]
---

# T-RUN-14 — A lake bound above setTimeout's maximum is refused or clamped

> **Filed 2026-11-29 under PROTOCOL §6.5** from the T-RUN-13 implementation (wf2-impl-T-RUN-13).

## Goal
`--oracle-build-timeout`, `TSL_ORACLE_BUILD_TIMEOUT` (analyze, drt) and `--lake-timeout`, `TSL_LAKE_TIMEOUT` (verify) never produce a bound that kills `lake` at once. A value above what the asynchronous adapter can wait for (2^31 - 1 ms, about 24.8 days) is either a usage error (exit 2) or clamped to that maximum. The choice is recorded in the handoff and in `docs/cli.md`.

## Why
`parseOracleBuildTimeout` accepts any positive finite number. `boundedToolchain` (`pipeline/drt-corpus.ts`) turns it into `timeoutMs`, and the asynchronous adapter (`lean/toolchain.ts`, `runAsync`) passes it to `setTimeout`. Node sets a delay above 2147483647 ms to 1 ms (with a `TimeoutOverflowWarning`). So `--oracle-build-timeout 3000000` (about 35 days) kills every `lake` call after 1 ms, and the run reports `oracle build timed out after 3000000s`. Found during T-RUN-13's mutation proof: a mutant that replaced the bound with `1e9` seconds killed the fake lake at once instead of letting it hang.

## Findings addressed
- C06.14: fully.

## Decision
- D-07: the bound lives in the adapter (`lean/toolchain.ts`) and the parse in `pipeline/drt-corpus.ts`; the commands only thread them through.

## Read first
`packages/cli/src/lean/toolchain.ts` (`runAsync`, the `setTimeout` of `options.timeoutMs`), `packages/cli/src/pipeline/drt-corpus.ts` (`parseOracleBuildTimeout`, `boundedToolchain`), `commands/verify.ts` (`lakeTimeoutSeconds`, T-RUN-13).

## Deliverables
- The parse refuses (or the adapter clamps) a bound above 2^31 - 1 ms. The synchronous adapter behaves the same way.
- A test: `--oracle-build-timeout 3000000` with a fake `lake` that answers after 2 s is not `timed out` (or is a usage error, per the choice).

## Acceptance criteria
- [x] `pnpm vitest run packages/cli/test/oracle-build.test.ts` exit 0
- [x] the new test fails with the current code (mutation: restore the unbounded parse)
- [x] `node scripts/check-plan.mjs` exit 0

## Out of scope
- Any other change to the bound's default or names.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T14:38Z · wf3-impl-T-RUN-14 · todo → review
- Choice (Goal: refuse or clamp): **clamp, in the adapter.** `processToolchain` (`lean/toolchain.ts`) clamps `timeoutMs` to `MAX_LAKE_TIMEOUT_MS = 2^31 - 1` once, and both adapters (`run`/`spawnSync` and `runAsync`/`setTimeout`) use the clamped value, so they behave the same and a timeout names the bound in force (`oracle build timed out after 2147483.647s`). Why clamp, not refuse: (1) the adapter is the one place every bound passes through (D-07: the bound lives in the adapter), so it also covers programmatic `timeoutSeconds`/`timeoutMs` callers, not only the three parsers; (2) refusing would need a distinct usage message, and the messages live in `commands/{analyze,drt,verify}.ts`, outside `touches` (the shared `parseOracleBuildTimeout` returning `null` would print the misleading "needs a positive number of seconds"); (3) a 24.8-day bound and a 35-day one are the same in practice. Recorded in `docs/cli.md` (the "Bounds and interrupts" paragraph and the `analyze` build-bound bullet) and in the `parseOracleBuildTimeout` doc comment (`pipeline/drt-corpus.ts`, comment only; the parse is unchanged and still accepts `3000000`).
- Probe (before the fix): `spawnSync("sleep",["2"],{timeout:3e9})` waits the 2 s (libuv takes a 64-bit timeout), while `setTimeout(f, 3e9)` fires after 1 ms with `TimeoutOverflowWarning`: only the asynchronous adapter was broken; the clamp keeps the two equal.
- Tests (new, `packages/cli/test/oracle-build.test.ts`, describe "a bound above setTimeout's maximum is clamped … (T-RUN-14)"): `parseOracleBuildTimeout("3000000")` is 3000000 and `corpusOracleAsync`/`corpusOracle` with that bound and a fake `lake` whose build answers after 2 s return the oracle command (not `timed out`); `processToolchain(…, { timeoutMs: 3e9 })` `buildAsync` and `build` both exit 0 on that lake. No test deleted; the T-RUN-09/T-RUN-13 bound tests stay untouched as regression guards.
- Acceptance:
  - `pnpm vitest run packages/cli/test/oracle-build.test.ts` → exit 0, 22 passed (load 29.86)
  - mutation (restore the unbounded bound: `Math.min(options.timeoutMs, MAX_LAKE_TIMEOUT_MS)` → `options.timeoutMs`) → both new tests FAIL (`LeanToolchainTimeout: lake did not finish within 3000000000 ms`, and the corpus oracle `oracle build timed out after 3000000s`); restored. The same 2 tests also failed before the fix was written (test-first).
  - `node scripts/check-plan.mjs` → exit 0 (521 tasks valid; only the stale-tracker warnings expected on a branch)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 ("front hygiene: ok"); no generator's output can change (no TSIR, Lean corpus or digest input touched); affected vitest: `packages/cli/test/lean-toolchain.test.ts packages/cli/test/lean-scenarios.test.ts` → exit 0, 69 passed; `packages/cli/test/drt.test.ts packages/cli/test/verify.test.ts` → exit 0, 63 passed.
- Full `pnpm check`: not run (§7: the diff touches none of the paths that require it); the reviewer's §9 run stands.
- `git diff --stat main...HEAD`: only the four `touches` paths and this task file; no tracker edits.
- Open: none.

### 2026-11-29T16:20Z · wf3-rev-T-RUN-14 · review → done
- §9.1 diff: only the four `touches` paths and this task file; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty. Deliverables met: `processToolchain` clamps once to `2 ** 31 - 1`, both adapters use the clamped value; the test drives `parseOracleBuildTimeout("3000000")` through `corpusOracleAsync`/`corpusOracle` with a lake that answers after 2 s. `verify` (`--lake-timeout`) also reaches the clamp (`commands/verify.ts` → `boundedToolchain` → `processToolchain`); `lean/toolchain.ts` holds the only `setTimeout` on a user bound. Out of scope respected (no default or name changed).
- Deviations judged: clamping instead of refusing is allowed by the Goal; it sits in the adapter (D-07) and covers programmatic callers. Docs (`docs/cli.md`) and the parse comment match the code. Not exporting the constant is fine because the tests check behaviour. The `.lake/config` nesting on `cp -a .lake ./.lake` is confirmed (`git ls-files .lake` lists `.lake/config/0/*`); it is an environment note, not a code issue.
- §9.2 acceptance (re-run): `pnpm vitest run packages/cli/test/oracle-build.test.ts` → exit 0, 22 passed; `node scripts/check-plan.mjs` → exit 0 (521 tasks valid, only the stale-tracker warnings expected on a branch).
- §9.3 mutations (T-RUN-14 tests, each restored): M1 no clamp (`Math.min(...)` → `options.timeoutMs`) → 2/2 FAIL; M2 limit `2 ** 31` (off by one) → 2/2 FAIL; M3 async `setTimeout` takes the unclamped `options.timeoutMs` → 2/2 FAIL; M4 sync `spawnSync` takes the unclamped value → survives. This is an equivalent mutant: libuv takes a 64-bit timeout, and only the timeout message after 24.8 days would differ. Test mutation T1 (lake answers at once, with M1 applied) → 2 pass, so the 2 s sleep is load-bearing. Throwaway probe (deleted): `buildAsync` with `timeoutMs` 2^31-1, 2^31 and Infinity waits out a 1 s lake with no `TimeoutOverflowWarning`; a 100 ms bound still throws `LeanToolchainTimeout` in both adapters.
- §9.4 cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; vitest `lean-toolchain lean-scenarios drt verify` → 4 files, 132 passed. No generator output can change.
- §9.5: rebased onto main 6a266c88 (T-CHK-29 merge plus the T-CHK-40 claim, `packages/front` only). R4: the task lists no regenerated artifacts. Full `pnpm check` once on the rebased tree: exit 1. All 90 steps ran, and the only failing step is vitest: 10518 tests, 4 failed. The failures are the 3 known `evaluate-decision.differential` tests and `packages/translate/test/oracle.test.ts` "no request that Node diverged on was answered by the oracle within the old 20 s window (T-TRK-03)", the known latent timing failure fixed by T-TRK-36. Load 12.67 20.41 22.69.
- baseline-only: yes
- Re-checks after the second rebase (wf3-rev-T-RUN-14): main moved to 07a02350. The new commits are the T-TRK-36 merge (`packages/translate/test/oracle.test.ts` and task files) and the T-OUT-09 claim; none touches `packages/cli`. Per §9.3 I re-ran only what they can affect: `pnpm typecheck:packages` → exit 0; `pnpm vitest run packages/translate/test/oracle.test.ts packages/cli/test/oracle-build.test.ts` → 2 files, 35 passed (the T-TRK-03 test now passes); `node scripts/check-plan.mjs` → exit 0. No full re-run.
