---
id: T-PS-19
title: "`check-isolation` \"short timeout at its end\" answers `unknown` under a loaded `pnpm check`"
phase: PS
lane: smt
status: done
owner: claude-impl-ps19
claimed_at: 2026-09-30T12:00:00Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/smt/test/check-isolation.test.ts"
  - "packages/smt/src/check.ts"
kpis: [TSL-E5]
adrs: []
evidence: []
ccr: null
---

# T-PS-19 — The check-isolation timeout test is load-sensitive

> **Filed by:** omp-lean-245 (T-P2-45 / T-P4-11), 2026-09-30.

## Goal

`packages/smt/test/check-isolation.test.ts` › "a script that sets a short timeout at its end does not bind the next check" passes deterministically inside a full `pnpm check`, or the isolation it asserts is shown to be broken and fixed.

## Why

In `pnpm check` (vitest with every package in parallel) the second check answered `unknown` where `sat` is expected (`expected 'unknown' to be 'sat'`), 2 of 3 full runs on 2026-09-30 (load averages ≈ 90 and ≈ 16–30); the file passes alone every time (12/12, run 4 times). T-P2-40's handoff records the same failure. Either the `(set-option :timeout 1)` of the first script still binds the next check when checks overlap (a real isolation bug in `check.ts`), or the second check hits its own time budget under load (a test budget that must not depend on machine load). Decide which with evidence; do not weaken the assertion.

## Acceptance criteria

- [x] root cause recorded (isolation leak vs. load budget) with a reproduction
- [x] the test passes in 5 consecutive `pnpm check` runs
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30T12:30Z · claude-impl-ps19 · claimed → review
- Root cause: **load budget, not an isolation leak.** `HARD` (64-bit product of two 32-bit factors) takes ≈ 18 s of Z3-wasm solver time on an idle machine (probe: 17.8–18.0 s, 6 samples); the check that must answer `sat` gave it 120 s, i.e. only ≈ 6.7× headroom, so any load that slowed the solver more than that (full `pnpm check`, load 42–90) made it answer `unknown` from its OWN `:timeout`. The same exposure was in two sibling tests (`rlimit` and "timed-out check", both `runCheck(HARD, 120_000)` → `sat`); T-P2-40/46/47 handoffs all record "timed out at 120 s".
- Evidence (scratch probe replicating runCheck's steps on one shared instance, with `reasonUnknown` and `global_param_get("timeout")`): after `A = HARD + (set-option :timeout 1)` the global `timeout` is `1` (so the option IS a Z3 global parameter), yet the next check B with budget T answered `unknown` at T ms (T = 1000/3000/8000/30000 → 1040/3007/8008/30091 ms, reason "timeout", global `timeout` = T), identical to a control where a neutral check ran before B (1011/3009/8011/30016 ms). A leaked 1 ms limit would answer in ≈ 3 ms. Controlled load reproduction: B = HARD with a 30 s budget → `sat` in 17.9 s idle, `unknown` after 30.09 s (reason "timeout") with 24 `yes` busy loops (12 cores); the neutral-before control behaves identically. `check.ts` isolates correctly: `global_param_reset_all()` then a fresh context/solver per check, the check's own `(set-option :timeout N)` prepended, checks of one instance serialized by the queue, other instances are separate wasm memories.
- Soundness of the timeout path: `runCheck` maps `Z3_L_UNDEF` to `unknown`; `solve.ts` `runTier` maps `unknown`, the wall-clock race and solver errors to `{kind: "unknown"}` and `solveOne` returns it before any `bounded` (the only exception, havoc-sat then exact-undecided, reports a non-exact counterexample that is REFUTED only after replay confirms it, reify.ts). No timeout path yields BOUNDED/PROVEN/REFUTED. `check.ts` unchanged.
- Did: `packages/smt/test/check-isolation.test.ts` — new `MEDIUM` (24-bit factoring of #xff800f, ≈ 0.43 s idle) for every check that must answer `sat` within its unchanged 120 s budget (≈ 280× headroom); `HARD` kept where a check must run out of time/resources (`timeout 1`, `rlimit 1`). No timeout, budget or assertion weakened; added control assertions that MEDIUM itself answers `unknown` under `(set-option :rlimit 1)` and under a trailing `(set-option :timeout 1)`, so the "does not bind the next check" tests prove their own sensitivity. Rationale comment above `MEDIUM`.
- Red check: mutating `check.ts` to leak (no `global_param_reset_all`, no prepended timeout for 120 s checks) → 5/12 fail in ms (pp, rlimit, timed-out, short-timeout, retirement); `-t "short timeout at its end"` alone → fails at `expect(b.status).toBe("sat")` after 136 ms. Reverted.
- Acceptance: `pnpm vitest run packages/smt` 20× sequential (load 5–12) → 102/102 each; 5× under 36 extra busy loops (load 62–134) → 102/102 each (30–44 s). `pnpm check` 5 consecutive runs in the worktree → exit 0 each (152 files / 4142 tests + 7; run 1 started at load 98). `pnpm tsc -p packages/tsconfig.json` → 0. `node scripts/check-plan.mjs` → OK. No spec change, no CCR.
- Evidence: scratch probes and logs (`probe1/2/3.mts`, `runs20.log`, `runs-load.log`, `check-runs.log`) in the session scratchpad; figures above.
- Deviations: none (`check.ts` in `touches` but needed no change).
- Open: none.
- Next: reviewer can re-run the red check by applying the mutation above.

### 2026-09-30T13:10Z · claude-reviewer-ps19 · review → done
- Review: approved. Rebased onto main (6a76d95e). Diff is test-only (`check-isolation.test.ts`) plus this file; no budget, timeout or assertion weakened — every `sat` check keeps its 120 s budget, HARD stays in every check that must exhaust a limit (`timeout 1`, `rlimit 1`), and the two new control assertions show MEDIUM answers `unknown` under `rlimit 1` and a trailing `timeout 1`, so the "does not bind the next check" tests keep their sensitivity. MEDIUM measured 0.35–0.7 s here.
- Isolation (independent read of `check.ts` + probes on one shared instance): `global_param_reset_all()` runs BEFORE each check (also covers checks that threw), fresh context/solver per check, the check's `:timeout` prepended, queue serializes checks of an instance (a check abandoned by solve.ts's 4× wall-clock race keeps the queue until Z3's own timeout ends it; the next check waits, it does not overlap). Probed with no leak: `memory_max_size`, `memory_high_watermark`, `smt/sat.random_seed`, `model.*`, `smt.arith.solver`, `verbose`/`warning`, trailing `timeout`/`rlimit` after `(check-sat)`, options set before a parse error. An Emscripten `exit(101)` (only via `memory_max_size`, which the driver never emits) rejects with a non-Error `ExitStatus`; the instance kept answering correctly afterwards (3 MEDIUM + a 60-check burst, all right); solve.ts maps the rejection to `unknown`.
- Added test (red-then-green): "a script that sets a limit and then fails to parse does not bind the next check" (rlimit before/after a parse error, pp.decimal before a parse error). Red with the reset moved to the success path only (1/13 fail, only this test); green on current code.
- Red check reproduced: no reset + no prepended timeout for 120 s checks → 6/13 fail in ms (the 5 named in the handoff + the new one); `-t "short timeout at its end"` alone → `expected 'unknown' to be 'sat'` at `b` after 341 ms.
- Soundness: solve.ts maps timeout/race/error/`unknown` to `{kind:"unknown"}` and returns it before `bounded`; havoc-sat + exact-undecided gives a non-exact counterexample that is REFUTED only on replay confirmation (reify.ts), else `unconfirmed`; analyze.ts per-function verdicts are per query. Found one label defect outside this task: `analyze --bench` labels an entry BOUNDED when any query is bounded, so a `spec` query `unknown` beside a bounded `no-fail` shows BOUNDED (KPI counts only REFUTED, so not inflated) → filed T-PS-21.
- Acceptance: `pnpm vitest run packages/smt` 3× (load 30–37) → 103/103 each; `pnpm check` in the worktree → exit 0 (153 files / 4165 tests + 7); `pnpm tsc -p packages/tsconfig.json` → 0; `node scripts/check-plan.mjs` → OK.
- Open: T-PS-21.

