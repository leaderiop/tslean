---
id: T-P6-480
title: "The gate knows no rule for the goldens and other data files, so one changed golden asks for every check"
phase: P6
lane: process
status: claimed
owner: obj-O1-rev-262
claimed_at: 2026-12-28T07:14Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/lib/gate-rules.mjs"
  - "scripts/check-steps/69-gate-readers.mjs"
  - "scripts/check-steps/README.md"
  - "tests/gate.test.ts"
  - "tests/gate-readers.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-480 — A changed data file asks for the checks that read it

> **Filed 2026-12-28T07:14Z under PROTOCOL §16** by obj-O1-rev-262, on the coordinator's order, a slice of O3. Found by a1633c41cdf09db76 in the landing of T-P6-429.

## Goal
A change of a data file asks for the checks whose tests and steps read it, and no red test hides behind that rule.

## Why
`scripts/gate.mjs` asks for every check when a path has no rule. No rule knows `fixtures/golden/tsir/`: the landing of T-P6-429 took 64 minutes and 344 minutes of processor time for two goldens and one part of the translator. Of the 251 landings of the last eight days the table of today would have asked for everything at 14: 11 times because of a golden, 3 times because of `vitest.config.ts`, which has no rule on purpose.

## Instructions
1. List the tracked data files that have no rule, from the table and `git ls-files`.
2. A rule for each kind that says which checks read it: from the records of what each test file reads, and from the scripts for the steps. What stays unknown still asks for everything.
3. A guard that is red when a recorded test reads a data file and the rule does not choose it.
4. The last ten landings: checks and processor time before and after.

## Acceptance criteria
- [ ] Rows: a golden asks for what reads it; a file of an unknown kind asks for everything
- [ ] The guard is red for a reader the rule leaves out, and says when it could not compare
- [ ] The checks and the processor time of the last ten landings, before and after
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
