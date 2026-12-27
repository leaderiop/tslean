---
id: T-P6-392
title: "One shared runner for hand-made mutants that keeps the test process warm"
phase: P6
lane: process
status: in-progress
owner: obj-O3
claimed_at: 2026-12-27T01:24Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/hand-mutants.mjs"
  - "tests/hand-mutants.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-392 — One shared runner for hand-made mutants that keeps the test process warm

> **Filed 2026-12-26 by the orchestrator** on the owner's request to find every way to use less processor without working less ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md), "Processor").

## Goal
An agent lists its mutants (file, old text, new text, test files); the runner applies each, runs only those tests in one living process, stops at the first failure and restores the file.

## Why
Agents ran 695 scripts of this kind in a day, each written again, with a new test process per mutant. Starting one small translator test file costs about 5 processor seconds, most of it before the first assertion.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)

## Instructions
1. Mutants are applied in a copy of the tree or behind a guard that restores the file on every end, a kill included; at the end the tree equals the start, checked by hash.
2. A mutant that does not apply, does not parse or does not change the file is an error, not a kill. A run in which no test ran is an error too.
3. Fail on a test that is red without a mutant.
4. The same mutants give the same verdicts as a fresh process per mutant: compare on 30 mutants of three finished tasks. If the warm process ever differs, a mutant that survives is run again in a fresh one before it is reported.
5. Name the runner in PROTOCOL §7 in one sentence. Run `npx vitest run tests/check-plan.test.ts` before and after.

## Acceptance criteria
- [ ] 30 old mutants: same verdicts, with the processor time of both ways
- [ ] Kill the runner in the middle: the tree is unchanged
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Less processor time never costs truth: no test is removed, weakened or run less often, unless nothing it reads has changed.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T01:52Z · obj-O3 · claimed → claimed
- Did: takeover. obj-O3 owns this task from here; wf199-impl-T-P6-392 has ended and left scripts/hand-mutants.mjs uncommitted in ../tsl-T-P6-392 (branch tsl/T-P6-392-hand-mutant-runner), which obj-O3 commits and continues.
