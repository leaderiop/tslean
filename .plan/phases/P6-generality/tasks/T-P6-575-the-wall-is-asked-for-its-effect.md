---
id: T-P6-575
title: 'The probe of the wall tries the calls that the filter forbids, instead of counting filters'
phase: P6
lane: process
status: claimed
owner: obj-O9
claimed_at: 2027-01-01T07:35Z
size: S
priority: normal
depends_on: [T-P6-472, T-P6-517]
human_gate: null
ccr: CCR-EL-828
touches:
  - "packages/cli/src/lean/wall.ts"
  - "packages/cli/src/lean/node-lean.d.ts"
  - "packages/cli/test/lean-wall.test.ts"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-828.md"
  - "docs/cli.md"
  - "docs/getting-started.md"
  - "scripts/lib/test-record-trace.c"
  - "tests/test-record.test.ts"
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/test-record.mjs"
  - "tests/declared-inputs.test.ts"
  - "tests/test-reuse.test.ts"
  - ".github/workflows/wall-arm.yml"
  - "tests/wall-arm-workflow.test.ts"
  - "packages/cli/test/lean-wall-trial.test.ts"
  - "vitest.config.ts"
  - "scripts/lib/gate-rules.mjs"
  - ".plan/phases/P6-generality/tasks/T-P6-816-the-wall-is-tried-on-an-arm-runner.md"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-575 — The probe of the wall tries the calls that the filter forbids

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O1, for O1 (no false result), on the coordinator's order after the repair of T-P6-472 (85b81a346).

## Goal
`verify` says that the wall holds only when each call that the filter forbids was tried behind it and refused.

## Why
The probe counts the filters of calls: behind the wall there must be more than `verify` has itself. One more filter need not be ours. A `bwrap` that drops ours and adds another passes. No run is known where this happens: the `bwrap` of the system sets the filter that it is given.

What is claimed is the effect. When a container around `verify` refuses these calls already, that is as good.

## Instructions
1. No shell can make such a call, and nothing of the system that can (perl, `keyctl`) is there for sure. A way that needs neither: a program of a few hundred bytes that `wall.ts` writes itself, as it writes the filter, for x86-64 and for AArch64. It makes `add_key`, `request_key` and `keyctl` with arguments that do nothing, on x86-64 also by the second table of numbers (x32), and says what each answered. Only "not permitted" (EPERM) holds the wall.
2. It lies in the folder that the probe may write. Where programs of that folder may not be started (`noexec`), say so in the reason, and look for another place before that costs anyone the wall.
3. Whether the count stays beside it is to be decided: it may not refuse a container that forbids the calls itself.

## Acceptance criteria
- [ ] A row: a `bwrap` that drops our filter and sets one that allows everything gives no wall; it gives one today
- [ ] A row: under an outer filter that refuses the calls, and under one that allows them, the right `bwrap` gives a wall
- [ ] A row for each call: a filter that lets this one through gives no wall
- [ ] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
