---
id: T-P6-118
title: "A slow check-step whose inputs did not change since a green run is not repeated"
phase: P6
lane: process
status: in-progress
owner: wf138-impl-T-P6-118
claimed_at: 2026-12-24T02:09Z
size: M
priority: critical-path
depends_on: [T-P6-115]
human_gate: null
touches:
  - "scripts/run-check.mjs"
  - "scripts/lib/step-record.mjs"
  - "scripts/check-steps/README.md"
  - "scripts/check-steps/51-lake-tslean-tests.mjs"
  - "scripts/check-steps/71-census-freshness.mjs"
  - "scripts/check-steps/80-drt-pr.mjs"
  - "scripts/check-steps/81-lean-scenarios.mjs"
  - "scripts/check-steps/88-census-generality-fresh.mjs"
  - "scripts/check-steps/90-report-claims.mjs"
  - "tests/step-record.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-118 — A slow check-step whose inputs did not change since a green run is not repeated

> **Filed 2026-12-23 by the orchestrator** (second batch) after the owner's message of the same day ("a better solution to have a better developement experience, we are wasting a lot of time").

## Goal
In a local full check, a slow deterministic check-step reuses its last green result when every input it reads is unchanged.

## Why
Measured from the agent logs of waves wf132 to wf136 (87 agents, 57.0 agent-hours; each call is counted once, by its main command): full checks 14.2 h, targeted tests 9.4 h, whole package suites 8.9 h, waits for load 6.4 h, other waits 6.8 h, thinking and writing 4.4 h.

The check-steps before vitest of wf136-train-4 took 1,383 s, on a loaded machine. The slowest: 51-lake-tslean-tests 466 s, 90-report-claims 157 s, 71-census-freshness 145 s, 88-census-generality-fresh 144 s, 80-drt-pr 75 s, 81-lean-scenarios 69 s, 89-generality-proofs 59 s. T-P6-98 changes one front-end source file; `lean/` is unchanged.

## Decision
- This is finding T4 of `.tasks/FINDINGS.md` again (the full check is slow and oversubscribes the machine). It is filed in P6 so that the running programme exit T-TRK-EXIT is not reopened. Related: T-TRK-02.
- D-01 (the full check stays a gate every task can rely on). No assertion is removed and no merge skips the full check.

## Read first
- `scripts/run-check.mjs`, `scripts/check-steps/README.md`, the seven steps above

## Instructions
1. A step opts in by exporting its complete inputs (files, directories, tool versions, environment). A step without the export always runs. Start with the seven steps above, and only where the inputs can be stated completely.
2. Record a green result under the hash of the inputs and of the step itself, outside the worktrees. A red or partial result is never recorded.
3. The run prints `REUSED <step> <hash> <recorded at>` and counts reused steps apart in its summary.
4. GitHub CI, `TSL_CHECK_PROFILE=local` and `TSL_CHECK_FRESH=1` run every step.
5. A step that builds something a later step needs still has to leave it built: check this for 51.

## Acceptance criteria
- [ ] `npx vitest run tests/step-record.test.ts` → exit 0: reuse, and a run after a change of each kind of input (source, fixture, script, tool version, environment); no record of a red step
- [ ] For each opted-in step, one hand-made fault in an input is still found by the step after a green record; the list is in the handoff
- [ ] Wall time of the steps before and after, with the loads, in the handoff
- [ ] `node scripts/check-plan.mjs` exits 0
- [ ] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- An input left out hides a failure: derive the list from what the step really opens, for example with `strace -f -e trace=openat`.

## Out of scope
- Caching vitest results.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
