---
id: T-P6-116
title: "A package suite that passed on a tree is not run again on the same tree"
phase: P6
lane: process
status: in-progress
owner: wf138-impl-T-P6-116
claimed_at: 2026-12-24T02:09Z
size: M
priority: critical-path
depends_on: [T-P6-115]
human_gate: null
touches:
  - "scripts/heavy.mjs"
  - "scripts/lib/suite-record.mjs"
  - "tests/suite-record.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-116 — A package suite that passed on a tree is not run again on the same tree

> **Filed 2026-12-23 by the orchestrator** after the owner's message of the same day ("a better solution to have a better developement experience, we are wasting a lot of time").

## Goal
A reviewer, a fix round or a rebase over plan-only commits reuses a recorded green suite of the same code instead of repeating it.

## Why
Measured from the agent logs of waves wf132 to wf136 (87 agents, 57.0 agent-hours; each call is counted once, by its main command): full checks 14.2 h, targeted tests 9.4 h, whole package suites 8.9 h, waits for load 6.4 h, other waits 6.8 h, thinking and writing 4.4 h.

The 87 agents were 25 implementers, 36 reviewers, 13 fixers and 13 trains. Reviewers repeat the whole suites that the implementer has just run, often on the same code.

## Decision
- This is finding T4 of `.tasks/FINDINGS.md` again (the full check is slow and oversubscribes the machine). It is filed in P6 so that the running programme exit T-TRK-EXIT is not reopened. Related: T-P6-115.
- D-01 (the full check stays a gate every task can rely on). No assertion is removed and no merge skips the full check.

## Read first
- PROTOCOL §7, §9, §9.1 step 6

## Instructions
1. `scripts/heavy.mjs --kind suite` records command, git tree hash without `.plan/` and `.tasks/`, toolchain versions, exit code, counts and time. It records only a clean worktree.
2. The same command on the same recorded tree prints the record and exits 0. A red run is never reused. `--fresh` runs it anyway.
3. Amend PROTOCOL §9: the reviewer may rely on a record made by the script, and still runs the task tests, their own mutants and their own probes. The full check before a merge is never reused.
4. Decide whether files the suites read under `.plan/` or `.tasks/` make the exclusion unsafe; if so, hash those too.

## Acceptance criteria
- [ ] `npx vitest run tests/suite-record.test.ts` → exit 0: reuse on the same tree, a run on a changed source, fixture, lockfile or dirty worktree, no reuse of a red run
- [ ] `npx vitest run tests/check-plan.test.ts` → exit 0
- [ ] `node scripts/check-plan.mjs` exits 0
- [ ] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- A record typed by hand in a handoff is no evidence; only the script writes one.

## Out of scope
- Reusing full checks.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
