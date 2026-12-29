---
id: T-P6-666
title: "Sixteen more test files start no command without a limit"
phase: P6
lane: process
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-29T22:51Z
size: S
priority: normal
depends_on: [T-P6-507]
human_gate: null
touches:
  - "packages/cli/test/cross-module-ref.test.ts"
  - "packages/cli/test/helper-ends.test.ts"
  - "packages/cli/test/oracle-build.test.ts"
  - "packages/cli/test/schema-domain-report.test.ts"
  - "packages/smt/test/solver-memory.test.ts"
  - "packages/translate/test/clock-reads.test.ts"
  - "packages/translate/test/constant-calls-function.test.ts"
  - "packages/translate/test/constant-initialiser-16.test.ts"
  - "packages/translate/test/container-reads.test.ts"
  - "packages/translate/test/date-local-time.test.ts"
  - "packages/translate/test/date-string-parse.test.ts"
  - "packages/translate/test/lean-reserved-names.test.ts"
  - "packages/translate/test/unsound-programs.test.ts"
  - "tests/blocking-calls-guard.test.ts"
  - "tests/gate-main-moved.test.ts"
  - "tests/gate-merge.test.ts"
  - "tests/spec-changes.test.ts"
  - "tests/stryker-lean-skip.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-666 — Sixteen more test files start no command without a limit

> **Filed 2026-12-29T22:51Z under PROTOCOL §16** (O3) by obj-O7-rev-421, a slice of T-P6-495: the files that no open task holds.

## Goal
`LEFT` in `tests/blocking-calls-guard.test.ts` has 38 calls in 11 files, and no longer 61 in 27.

## Why
A command that hangs holds the whole run for good. The rest of T-P6-495 waits for files of others; these need not.

## Instructions
1. As T-P6-495 says: `runCommand` or `outputOf` of `tests/support/run-command.mjs`, and `chmodSync` for `chmod`. A converted row still refuses what it refused before.
2. `running` in `packages/cli/test/helper-ends.test.ts`: a `ps` that was killed or not started is no answer.

## Acceptance criteria
- [ ] The 16 files are off `LEFT`, and no number is raised
- [ ] A `ps` that is killed at its limit does not count as "not running"
- [ ] Every changed test file was run
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
