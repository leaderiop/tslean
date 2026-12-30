---
id: T-P6-733
title: "The suites of a gate begin beside its quick checks, and a red quick check ends them"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-30T21:12Z
size: S
priority: critical-path
depends_on: [T-P6-730]
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "tests/gate-stages.test.ts"
  - "scripts/lib/check-slots.mjs"
  - "tests/heavy-guards.test.ts"
  - "tests/support/gate-world.ts"
  - "tests/gate.test.ts"
  - "tests/support/gate-world.ts"
  - "vitest.config.ts"
  - "scripts/lib/declared-inputs.mjs"
  - "tests/declared-inputs.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-733 — The suites begin beside the quick checks

> **Filed 2026-12-30 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order.

## Goal
A gate is as long as its build of Lean and its longest suite. The quick checks add nothing to it when they are green.

## Why
Today each stage waits for the whole one before: quick checks, build of Lean, suites, what judges their records. The quick checks take 42 to 62 s (d038954d3: 62, 8402a5d78: 62, a1d30df4a: 47), and nothing else runs in that time.

**Calculated gain: the time of the quick checks, 42 to 62 s for each gate.** With a build of Lean it is the shorter of the two.

## Scope
1. The build of Lean begins with the quick checks. The suites begin when it is green, or at once when there is none. What judges the records still waits for all.
2. A quick check that is not green ends the build and the suites that run, with their whole process groups, and no other begins. The gate waits until they are gone. An ended check has no record, as if it had not begun. One that had its own result by then keeps it.
3. The other quick checks go on to their end, as today, so that one gate shows all that are red.
4. Memory: a suite still begins only when `heavy.mjs` finds enough of it free. The quick checks have no place in that queue and need about 2 GiB.

## Acceptance
- [ ] Rows: a suite begins while a quick check runs; none begins before the build is green; a red quick check ends a suite and what it started, no record stays, and the next gate runs it; a suite that was green before keeps its record; what judges the records waits for the quick checks
- [ ] The clock of a gate before and after, measured on one tree, beside the calculated gain. It lands only with at least half of that
- [ ] `pnpm check` exits 0
