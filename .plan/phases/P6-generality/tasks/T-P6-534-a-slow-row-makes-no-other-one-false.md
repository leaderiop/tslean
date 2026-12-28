---
id: T-P6-534
title: "A row that ran into its time limit makes no later row of a-defect-is-loud false"
phase: P6
lane: process
status: done
owner: obj-O2
claimed_at: 2026-12-28T17:15Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/a-defect-is-loud.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-534 — A slow row makes no other one false

> **Filed 2026-12-28T17:15Z under PROTOCOL §16** by obj-O2, on the coordinator's order, a slice of O3. Two of the red rows in the full check of 41d47a934.

## Goal
A row of `a-defect-is-loud.test.ts` that runs out of time is red alone, and the slowest row does no work that it does not need.

## Why
- "analyze, whose analysis goes on", for more declarations than allowed, ran into its 60 s. Vitest starts the next row then, while the command of the first one still runs in the same process. Its end takes the planted error and the watched console away in the middle of the next row, whose text was then another one: "ts-lean internal error: TypeError: planted".
- The row analyzes 21 functions and looks for a counterexample of each. It needs 21 declarations and the entry of one function in the report. Alone at low weight it takes 5 to 6 s.

## Instructions
1. After each row, wait for the command that it started, with a time of its own.
2. One function with a counterexample is enough; the others have none.

## Acceptance criteria
- [x] With a limit that the first row cannot meet, the row after it is green (tried by hand, both ways)
- [x] The rows expect what they expected
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T17:19Z · obj-O2 · claimed → review
- Did: branch `tsl/T-P6-534-slow-row`, 15f80764c, one file. `afterEach` waits for the command of the row (300 s of its own); the row that analyzes 21 functions has 120 s in place of 60, as the `verify` rows have.
- Acceptance: packages/cli/test/a-defect-is-loud.test.ts → 26 passed; tsc 0 before the last edit, which put back the old programs and changed one number
- Tree: 47bbe0f28772e3d1883bb96900d77843379fbc30; base 2fbadf4e3
- Baseline-only: no
- Probes: with a limit of 0.7 s for the first row only: without the wait the row after it is red too, with another text for people; with it the first alone
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: the commit above; full check deferred (§9.2)
- Deviations: 1. Instruction 2 is not done, since its reason was wrong: with one counterexample in place of 21 the row took 7.0 s, before 6.2 s. The number of functions has to exceed the limit of 20, and the time goes to the solver and to starting workers for each function.
- Open: none
- Next: nothing

### 2026-12-28T17:23Z · obj-O2 · review → review
- Did: head 24fdb70fd, after the review: the wait goes on while the row starts further commands
- Acceptance: packages/cli/test/a-defect-is-loud.test.ts → 26 passed; tsc 0
- Tree: 9ba159e53b1aed7f9500c6d4f346b0c95fc07ca1
- Probes: an added row with two `analyze` commands and a limit of 0.3 s: with the wait for one command the row after it is red too, with the loop only the added row

### 2026-12-28T17:25Z · a091-successor · review → done
- Verdict: APPROVED, code 24fdb70fd. It holds for a rebase with the same content.
- By reading: the wait covers the command that runs when the row runs out of time, and each one that the row starts when it goes on. The timer between two looks lets the row go on first; in these rows nothing slow is awaited between two commands. The 120 s and the deviation from Instruction 2 are right.
- Changed on request: 15f80764c waited for one command only. In a small test file of the same shape the row after was red then, and green with the loop.
- Run by me, at low weight, on 24fdb70fd: `packages/cli/test/a-defect-is-loud.test.ts`, 26 of 26.
- **Not run by me**: tsc, and the trial with two `analyze` commands; both are the author's.
- Open: `pnpm check`, deferred to the sentinel (PROTOCOL §9.2).
