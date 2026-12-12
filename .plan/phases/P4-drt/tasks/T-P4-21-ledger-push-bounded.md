---
id: T-P4-21
title: "Bound the runner's mutation-ledger push in time and test its GIT_SSH BatchMode default"
phase: P4
lane: drt
status: done
owner: wf57-impl-T-P4-21
claimed_at: 2026-12-12T17:53:44Z
size: S
priority: normal
depends_on: [T-P4-20]
human_gate: null
touches:
  - "scripts/mutation-runner.mjs"
  - "tests/mutation-runner.test.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
---

# T-P4-21 — Bound the runner's `mutation-ledger` push in time and test its `GIT_SSH` BatchMode default

## Goal
A stalled network connection during the runner's ledger push (T-P4-20) can no longer hold the runner lock or the oneshot unit indefinitely: the push fails within a bounded time, exits 1, and the next hourly run retries. The `GIT_SSH` half of the BatchMode default is covered by a test.

## Why
T-P4-20's reviewer (wave 56, 2026-12-12) left three non-blocking findings:
1. `pushLedger` calls `execFileSync` with no timeout; `tsl-mutation-runner.service` has `TimeoutStartSec=infinity`, so a stalled TCP connection keeps the lock busy and stops every later run, attestations and heartbeats included, which turns the nightly liveness check red after STALE_DAYS (T-P4-19).
2. Mutation survivor (a): the `GIT_SSH` clause of the BatchMode default has no test.
3. `GIT_SSH_COMMAND` overrides any `core.sshCommand`; operators configure ssh through `~/.config/tsl-mutation-runner.env` (documented in the header). Keep that documented; no change needed beyond confirming the header says it.

## Read first
- `scripts/mutation-runner.mjs` (`pushLedger`, header)
- `tests/mutation-runner.test.ts` (the T-P4-20 push tests with local bare remotes)
- `.plan/phases/P4-drt/tasks/T-P4-20-mutation-ledger-push.md` (handoff log, reviewer findings)

## Deliverables
- `scripts/mutation-runner.mjs`: the push has a time bound (an `execFileSync` `timeout` plus `killSignal`, and ssh `-o ConnectTimeout=… -o ServerAliveInterval=… -o ServerAliveCountMax=…` added to the BatchMode default), configurable by an env var documented in the header; a timeout is reported as a push failure (exit 1), never as success, and the lock and worktree are still released.
- `tests/mutation-runner.test.ts`: a test that a push which hangs (for example a remote whose `GIT_SSH`/ssh command sleeps) is cut off within the bound and the run exits 1 with the lock released; a test that kills mutation survivor (a), the `GIT_SSH` BatchMode default.

## Instructions
1. Read `pushLedger` and the T-P4-20 tests. Add the bound without changing the push's ref, fast-forward-only and never-force rules.
2. Write the hang test with a local fake ssh/`GIT_SSH` program that sleeps; never touch the network, the real `~/.local/state/tsl-mutation-runner` or the real `mutation-ledger` remote.
3. Never stop or restart the live `tsl-mutation-runner` unit; it runs this script from the primary checkout.

## Acceptance criteria
- [x] A hanging push ends within the configured bound and the run exits 1 with the lock released — `npx vitest run tests/mutation-runner.test.ts` → passes, including the new hang test
- [x] Planting a removal of the `GIT_SSH` BatchMode clause makes a test fail (reviewer mutation)
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- A timeout set only on `execFileSync` kills git but may leave the ssh child; use a kill signal that reaches the process group, or rely on ssh's own keep-alive options as well.
- Keep the test's bound small (seconds) so the test stays inside its check-step 68 budget.

## Out of scope
- Changing what is pushed or when (T-P4-20). The 7 green nights (T-P4-19).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12T19:50Z · wf57-impl-T-P4-21 · claimed → in-progress → review
- Did: `scripts/mutation-runner.mjs`: `pushLedger` runs `git push` through `spawnSync` with `detached: true` (git leads a new process group), `timeout` = `pushTimeoutMs(env)` and `killSignal: "SIGKILL"`; on `ETIMEDOUT` it also kills the rest of the group (`process.kill(-pid, "SIGKILL")`: the ssh child, which `spawnSync` alone leaves running) and throws `git push <remote>: timed out after <n> s (TSL_LEDGER_PUSH_TIMEOUT)`, which `runOnce` reports as `ledger push failed: …` (exit 1) with the lock and worktree released by the existing `finally`. New exports `LEDGER_PUSH_TIMEOUT_S` (300), `LEDGER_SSH_OPTIONS` (`BatchMode=yes`, `ConnectTimeout=30`, `ServerAliveInterval=15`, `ServerAliveCountMax=4`, now the default `GIT_SSH_COMMAND`), `pushTimeoutMs` (`TSL_LEDGER_PUSH_TIMEOUT` seconds, positive decimal; any other value is refused as a push failure, never a silent default). Ref, refspec, fast-forward-only and never-force rules unchanged. Header: step 5 documents the bound and `TSL_LEDGER_PUSH_TIMEOUT`; the push-access paragraph now says the default `GIT_SSH_COMMAND` overrides `core.sshCommand`, so ssh is configured in `~/.config/tsl-mutation-runner.env` (finding 3), and that an own `GIT_SSH_COMMAND`/`GIT_SSH` replaces the default whole while the time bound still applies.
  `tests/mutation-runner.test.ts` (+4 tests): own `GIT_SSH` with `GIT_SSH_COMMAND` unset runs, never the default ssh (finding 2, survivor (a)); the default ssh argv carries the keep-alive options; `pushTimeoutMs` default/valid/refused values; a hanging push (fake `GIT_SSH_COMMAND` that records its pid and `exec sleep 120` holding git's stderr, `TSL_LEDGER_PUSH_TIMEOUT=1`, `ssh://…example.invalid` remote, no network) ends with `pushError` `… timed out after 1 s …`, the run under 30 s, every recorded ssh pid dead (ESRCH), worktrees empty, `lockHolder` null, `main` → 1, and an invalid bound (`soon`) is a push failure. Nothing touches `~/.local/state/tsl-mutation-runner`, the live unit or the real `mutation-ledger` remote.
- Acceptance:
  - `npx vitest run tests/mutation-runner.test.ts` → exit 0, 55 passed (51 before + 4 new), 14.1 s; hang test alone 3× → 1 passed each, no `sleep 120` left behind
  - GIT_SSH clause removal (`env.GIT_SSH_COMMAND === undefined && env.GIT_SSH === undefined` → `env.GIT_SSH_COMMAND === undefined`) → 1 failed: "an own GIT_SSH (GIT_SSH_COMMAND unset) replaces the batch-mode default too" (reviewer re-checks)
  - `pnpm check` exits 0: deferred to §9 step 5 (see the implementer full run below)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (`front hygiene: ok`); `node scripts/check-plan.mjs` → exit 0 (680 tasks valid). No generator output can change (no generator input touched). No package touched, so no package suite; check-step 68 budgets cover only tsir/front/translate (ran ok in the full run).
- Full run (§7 exception (a): the diff touches `scripts/**`; one run): `pnpm check` in the worktree → exit 1; 95 of 96 steps ok; vitest 15793 tests: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests plus 1 ratchet UNEXPECTED FAILURE `tests/mutation-ledger.test.ts > wiring > stryker.config.mjs mutates exactly fullMutateScope(pkg) unless TSL_STRYKER_MUTATE narrows it` (`the iterate profile has no phase "B"`, i.e. a `TSL_STRYKER_PHASE=B` seen by the config at that moment). Re-run alone per §11.10: `-t "mutates exactly fullMutateScope"` → 1 passed; the whole file `npx vitest run tests/mutation-ledger.test.ts` → 36 passed; load 9.76 13.67 15.53 (full run peaked ~19). Neither that file nor `stryker.config*.mjs`/`scripts/mutation-ledger.mjs` is in this diff, and the new tests never set `process.env.TSL_STRYKER_*`. Log: worktree `.tmp/full-check.log` (gitignored).
- Tree: base 1b7220ef0 (claim commit on main).
- Baseline-only: no (one load flake that passes alone, above; otherwise baseline-only).
- Probes (implementer mutations, each → killing test): M1 drop the `GIT_SSH` clause → own-GIT_SSH test; M2 drop the group kill → hang test (ssh pid alive); M3 drop `detached` → hang test; M4 drop `timeout` → hang test; M5 drop the bound's validation → `pushTimeoutMs` test and hang test (`soon`); M5b drop the numeric regex (`1e3`/`0x10` accepted) → `pushTimeoutMs` test; M6 default ssh options reduced to BatchMode → keep-alive test; M7 timeout branch disabled (`if (false)`) → hang test (message); M8 empty string not the default → `pushTimeoutMs` test; M9 non-zero exit no longer an error (`|| result.status !== 0` removed) → the T-P4-20 diverged-remote and unreachable-remote tests. Survivors: none.
- Regenerated artifacts: unchanged.
- Flakes: `tests/mutation-ledger.test.ts` wiring test, above (passed alone, load 9.76).
- Evidence: this entry; branch tsl/T-P4-21-ledger-push-bounded.
- Deviations: 1. The deliverable names an `execFileSync` `timeout` plus `killSignal`; the code uses `spawnSync` with the same `timeout`/`killSignal` plus `detached` and an explicit group kill, because `execFileSync` exposes no pid to kill the ssh child that the Pitfalls warn about (accepted, within the Pitfalls). 2. The orchestration prompt framed this as a change request; the task was a fresh `todo`, claimed normally (plan(claim) 1b7220ef0).
- Open: none.
- Next: reviewer: §9 solo (§7 exception (a), scripts/**). Never stop or restart the live `tsl-mutation-runner` unit; the new default takes effect at its next hourly run after merge.

### 2026-12-12T21:40Z · wf57-rev-T-P4-21 · review → done
- Verdict: approved. `train: solo` (§7 exception (a): the diff touches `scripts/**`, so §9 step 5 solo: full gate once, then merge).
- Step 1 (diff): only `scripts/mutation-runner.mjs`, `tests/mutation-runner.test.ts` and this task file changed (all in touches); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Ref, refspec (`LEDGER_PUSH_REFSPEC`), `--porcelain`, no force: unchanged. Header documents the bound, `TSL_LEDGER_PUSH_TIMEOUT` and that the default `GIT_SSH_COMMAND` overrides `core.sshCommand` (finding 3). Deviation 1 (`spawnSync` + `detached` + group kill instead of `execFileSync`): accepted; `execFileSync` returns no pid, and the Pitfalls ask for a kill that reaches the process group; reviewer mutations R1/R2 below show the group kill is load-bearing. Deviation 2 (fresh claim): matches main's history (1b7220ef0).
- Step 2 (acceptance, own run): `npx vitest run tests/mutation-runner.test.ts` → exit 0, 55 passed (16.7 s, load 13.46); no `sleep 120` left afterwards. GIT_SSH clause removal → killed (R6 below), so acceptance line 2 holds.
- Step 3 (reviewer mutations, independent, whole file each): R1 drop `process.kill(-pid)` → killed (hang test); R2 `detached: false` → killed (hang test); R3 `killSignal` SIGTERM → survived, equivalent on reachable inputs (git dies on SIGTERM too and the group is SIGKILLed after; the SIGKILL rationale is a stuck-write case no test can reach); R4 `ETIMEDOUT` branch never taken → killed (hang test message); R5 `seconds < 0` → killed (pushTimeoutMs test); R6 drop the `GIT_SSH` clause → killed (own-GIT_SSH test); R7 drop `ConnectTimeout=30` → killed (keep-alive test); R8 `""` no longer the default → killed (pushTimeoutMs test); R9 drop `|| result.status !== 0` → killed (diverged-remote and unreachable-remote tests); R10 drop `timeout` → killed (hang test, 240 s); test mutation T1 fake ssh exits instead of hanging → killed (hang test). Survivors: R3 (equivalent, above).
- Step 4 (cheap gates): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (680 tasks valid; stale-tracker warning only, expected on a branch). No generator input touched; no package touched.
- Step 5: rebased onto main 62f5779fa (new commit: a plan claim only); R4: no regenerated artifact listed, nothing to regenerate. Full gate in the worktree, detached: `pnpm check` → exit 0, `run-check: all steps passed`; vitest 15793 tests, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests, 15790 passed; the hang test passed inside it (1242 ms) while the load peaked at about 41 (other agents). baseline-only: yes.
- Non-blocking note (not a bounce): `pushTimeoutMs` accepts a positive value under 0.0005 s (e.g. `TSL_LEDGER_PUSH_TIMEOUT=0.0001`) and rounds it to 0 ms, which `spawnSync` reads as "no timeout"; only an absurd operator value reaches it. A follow-up may refuse values that round to 0.
- Open: none. Next: merge from the primary checkout; the live unit picks the change up at its next hourly run (not stopped or restarted).
