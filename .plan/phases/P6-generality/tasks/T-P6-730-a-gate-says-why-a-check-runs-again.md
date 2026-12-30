---
id: T-P6-730
title: "A gate keeps the logs of the runs before, and says of each check that runs again what is different"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-30T20:52Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "vitest.config.ts"
  - "scripts/gate.mjs"
  - "tests/gate-again.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-730 — A gate says why a check runs again

> **Filed 2026-12-30 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order.

## Goal
After a red gate, the next start says by itself what each check runs again for.

## Why
- In the two landing places, 2026-12-29 14:24 to 12-30 21:31, second and later runs of a check before the merge took 162,000 s of processor time. 83,500 s of them were checks that had been green beside a red one.
- Why these ran again cannot be said now: each run writes its log over that of the run before.

## Scope
1. A check that runs moves the log of the run before to `before/<check>.<time it ended>.log` in the folder of the gate's records. Logs older than 7 days go: a stack has landed or been given up by then.
2. After a check whose earlier result is not on `main`, one line says: how that run ended and at which commit, which files that the check reads are different since, and the reasons that the reuse of test results gives for the files without a record (packages, scripts in every key, settings, files).
3. No script that is in every key changes, and no verdict.

T-P6-718 names `scripts/gate.mjs` in its touches; its branch did not change it when this was filed.

## Acceptance
- [ ] Rows for: again after red, with the changed file; again beside a red one; the reasons of the reuse in the line; nothing after a landing or at the first run; the log before is kept, and one older than 7 days goes
- [ ] `pnpm check` exits 0
