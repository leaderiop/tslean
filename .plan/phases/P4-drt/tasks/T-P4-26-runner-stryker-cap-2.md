---
id: T-P4-26
title: "The mutation runner's own Stryker cap follows §14: 3 -> 2"
phase: P4
lane: drt
status: in-progress
owner: wf76-impl-T-P4-26
claimed_at: 2026-12-14T16:18:32Z
size: S
priority: critical-path
depends_on: [T-P4-25]
human_gate: null
touches:
  - "scripts/mutation-runner.mjs"
  - "tests/mutation-runner.test.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
---

# T-P4-26 — The mutation runner's own Stryker cap follows §14: 3 -> 2

## Goal
`scripts/mutation-runner.mjs` admits a Stryker run only when fewer than **2** Stryker runs are on the machine, matching PROTOCOL §14 (commit ace99e9ac).

## Why
PROTOCOL §14 lowered the machine-wide Stryker cap from 3 to 2 on 2026-12-14: three runs at concurrency 8 held the load around 44–58 and starved every load-guarded full check (T-P6-05 waited over 3 h). The systemd runner still has `export const STRYKER_CAP = 3` (line 124) and comments at lines 83, 85 and 209 saying 3. The orchestrator keeps `tsl-mutation-runner.timer` paused until this merges.

## Read first
- `.plan/PROTOCOL.md` §14 (the Stryker cap paragraph).
- `scripts/mutation-runner.mjs`: `STRYKER_CAP`, `waitForSlot`, `strykerRunning`, the header comments near lines 80–90.
- `tests/mutation-runner.test.ts`: the `waitForSlot` tests.

## Deliverables
1. `STRYKER_CAP = 2`; the comments (lines ~83, ~85, ~209) say 2.
2. A test pins the default: `waitForSlot` with its default cap waits while 2 runs are live and admits at 1 (fake `countRunning`, `sleep`, `sampleLoad`; no real waiting, no Stryker).

## Instructions
1. Never stop, restart or edit the live `tsl-mutation-runner` unit or `~/.local/state/tsl-mutation-runner`.
2. Never run Stryker in tests.

## Acceptance criteria
- [ ] `npx vitest run tests/mutation-runner.test.ts` → passes, including the default-cap test (which fails with `STRYKER_CAP = 3`)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5; solo merge, `scripts/**`)

## Pitfalls
- Don't change `LOAD_LIMIT` or the concurrency formula; only the cap.

## Out of scope
- Any other runner behaviour. Mutation testing on CI (owner decision 2026-12-13: none).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-14 orchestrator: filed
- Filed after T-P4-25 merged (1c8e10e46), following the §14 cap change ace99e9ac.
