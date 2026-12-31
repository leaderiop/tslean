---
id: T-P6-776
title: "Seven more test files start no command without a limit"
phase: P6
lane: process
status: in-progress
owner: obj-O7-rev-421
claimed_at: 2026-12-31T08:37Z
size: S
priority: normal
depends_on: [T-P6-666]
human_gate: null
touches:
  - "packages/cli/test/pipeline.test.ts"
  - "scripts/gate-together.mjs"
  - "tests/blocking-calls-guard.test.ts"
  - "tests/gate.test.ts"
  - "tests/mutation-scope.test.ts"
  - "tests/step-record.test.ts"
  - "tests/suite-record.test.ts"
  - "tests/support/gate-world.ts"
  - "tests/test-record.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-776 — Seven more test files start no command without a limit

> **Filed 2026-12-31T08:37Z under PROTOCOL §16** (O3) by obj-O7-rev-421, on the coordinator's order: the slice of T-P6-495 whose files no open branch of others changes.

## Goal
`LEFT` in `tests/blocking-calls-guard.test.ts` has 17 calls in 4 files, and no longer 38 in 11.

## Why
A command that hangs holds the whole run for good. The other four files are changed by open branches: `lean-toolchain` (T-P6-775), `gate-table`, `heavy-queue` and `test-reuse` (T-P6-749, 760, 765).

## Instructions
As T-P6-495 says: `runCommand` or `outputOf` of `tests/support/run-command.mjs`. A converted row still refuses what it refused before, and a limit is shorter than that of its row.

## Acceptance criteria
- [ ] The seven files are off `LEFT`, and no number is raised
- [ ] Every changed test file was run, and each file that uses `tests/support/gate-world.ts`
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
