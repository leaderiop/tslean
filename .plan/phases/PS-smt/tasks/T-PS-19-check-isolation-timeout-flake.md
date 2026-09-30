---
id: T-PS-19
title: "`check-isolation` \"short timeout at its end\" answers `unknown` under a loaded `pnpm check`"
phase: PS
lane: smt
status: claimed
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

- [ ] root cause recorded (isolation leak vs. load budget) with a reproduction
- [ ] the test passes in 5 consecutive `pnpm check` runs
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
