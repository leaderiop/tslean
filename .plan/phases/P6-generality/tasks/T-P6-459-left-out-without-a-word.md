---
id: T-P6-459
title: "`analyze` leaves out the comparison with Lean when its oracle is missing or was killed, exits 0, and only the report file says it"
phase: P6
lane: evidence
status: claimed
owner: obj-O7
claimed_at: 2026-12-28T02:44Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/lean-comparison.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/src/commands/report.ts"
  - "packages/cli/test/lean-comparison.test.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "packages/cli/test/drt-nothing-compared.test.ts"
  - "packages/cli/test/report.test.ts"
  - "packages/cli/test/verify-project.test.ts"
  - "docs/cli.md"
  - "spec/README.md"
  - "spec/components/010-smt-analyzer.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-485
---

# T-P6-459 — What was left out is on the terminal

> **Filed 2026-12-28T02:44Z under PROTOCOL §16** by obj-O7, a slice of O9, on the coordinator's order. Found while T-P6-448 looked at a Lean without memory.

## Goal
Who reads the terminal of a command knows which comparison did not happen, why, and what to do about it.

## Why
`ts-lean analyze --project p --oracle /nonexistent` prints its verdicts and exits 0. That Lean was compared on none of the 4 counterexamples is only in the report file, and the reader takes the run for a comparison that passed. The same when Lean was killed for lack of memory.

## Read first
- `analyzeRun` in `packages/cli/src/commands/analyze.ts`; EL-COMP-010 §7; `comparedLines` in `commands/drt.ts` (T-P6-411)

## Instructions
1. `analyze` says beside its results on how many counterexamples Lean was compared, and for the others the cause and the way out.
2. A table of every part of `analyze`, `verify`, `drt` and `report` that can be left out without a word; each silent one gets a line and a test, or a line under O9.
3. No exit code changes here. What each mode does today goes to the coordinator first.

## Acceptance criteria
- [ ] `npx vitest run packages/cli/test/lean-comparison.test.ts packages/cli/test/analyze-lean-replay.test.ts packages/cli/test/report.test.ts packages/cli/test/drt-nothing-compared.test.ts packages/cli/test/verify-project.test.ts` → exit 0, red before
- [ ] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The exit code of `ts-lean report` and of check step 90 for an analysis without Lean: the coordinator decides.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T02:44Z · obj-O7 · claim
- Branch `tsl/O9-said-on-the-terminal`, worktree `../tsl-O9-said`, on main at 86f2a4f0d. `commands/verify.ts` gets two lines in `finish`; T-P6-415, 429, 439, 441 and 454 hold it, so it is not in `touches`.
