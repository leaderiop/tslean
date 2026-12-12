---
id: T-P4-21
title: "Bound the runner's mutation-ledger push in time and test its GIT_SSH BatchMode default"
phase: P4
lane: drt
status: claimed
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
- [ ] A hanging push ends within the configured bound and the run exits 1 with the lock released — `npx vitest run tests/mutation-runner.test.ts` → passes, including the new hang test
- [ ] Planting a removal of the `GIT_SSH` BatchMode clause makes a test fail (reviewer mutation)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- A timeout set only on `execFileSync` kills git but may leave the ssh child; use a kill signal that reaches the process group, or rely on ssh's own keep-alive options as well.
- Keep the test's bound small (seconds) so the test stays inside its check-step 68 budget.

## Out of scope
- Changing what is pushed or when (T-P4-20). The 7 green nights (T-P4-19).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
