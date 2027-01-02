---
id: T-P6-893
title: "The test files that a round changes run under the Node of GitHub too"
phase: P6
lane: process
status: in-progress
owner: obj-landing-2
claimed_at: 2027-01-02T11:36Z
size: S
priority: critical-path
depends_on: [T-P6-885]
human_gate: null
touches:
  - "scripts/other-node.mjs"
  - "scripts/test-record.mjs"
  - "scripts/lib/first-stage.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "tests/other-node.test.ts"
  - "tests/gate-table.test.ts"
  - "tests/test-reuse-commands.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-893 — A test file that a round changes is green under the Node of GitHub before it lands

> **Filed 2027-01-02 under PROTOCOL §16** (O3) by obj-landing-2, by order of the coordinator. Reviewer: a92d7a85af4dcdf1b.

## Goal
The gate runs each test file that a round adds or changes once under the Node of `.node-version` (22.22.0) as well, before the merge.

## Why
The landing places have Node 26.13.0. GitHub and the box before a push have 22.22.0. A row that says what an engine does can be green here and red there. That shows only after the merge, and then nothing can be pushed. On d924f8127 (2027-01-02) it was four rows of packages/front/test/what-a-load-gives.test.ts.

## Instructions
1. The gate runs the changed test files under that Node, in its first stage, with records of their own whose key has that Node.
2. Only the changed ones. Say what it would have cost in the last ten rounds, and which reds of the last week it would have found.

## Acceptance criteria
- [ ] Rows: that Node starts the run and is first in the PATH; its records are apart; a Node that is not there is red; only changed test files ask for it
- [ ] The four rows of d924f8127 are found by it
- [ ] The price of the last ten rounds and the reds of the last week stand here
- [ ] Each rule has a mutant by hand that is killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Ubuntu itself: another `sh`, `timeout` or file system. The box before the push keeps looking at that.
- A source that says something else under Node 22 while no test file changes. The box does not see that either, GitHub does.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
