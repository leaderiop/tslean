---
id: T-P6-437
title: "gate.mjs --merge refuses as soon as main has gained code, and a person rebases and starts the gate again: it rebases by itself, judges the merged tree again and merges"
phase: P6
lane: process
status: claimed
owner: obj-O3-375
claimed_at: 2026-12-27T21:43Z
size: S
priority: normal
depends_on: [T-P6-418, T-P6-433]
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "tests/gate.test.ts"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/gate-rebase.mjs"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-437 — The gate follows main

> **Filed 2026-12-27T21:43Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
A reviewed branch lands without a person between two gates, and what lands was judged as it lands.

## Why
Every landing of code makes each other branch rebase by hand and start its gate again. The gate repeats only the checks the difference can affect, and inside a suite only the test files whose inputs changed (T-P6-375), so the second gate is mostly short; the wait for somebody to start it is not.

## Read first
- `scripts/gate.mjs` (`merge`, `refuseBehind`, `requireGreen`), PROTOCOL §9.2 rule 3.

## Instructions
1. When main has gained code, `--merge` rebases the branch, runs the gate on the merged tree and goes on. Nothing is judged by a guess about which side can affect what: every check whose paths changed since it was green runs, on the tree that lands.
2. It stops, with the branch as it was, when the rebase has a conflict. It stops, and says why, when a check is red, or when both sides changed the lockfile, a setting or a file no rule knows.
3. The lock of main is held for the fast-forward and the trackers only.
4. A branch that was not green before its rebase is not merged: the first gate stays a step of the reviewer.

## Acceptance criteria
- [ ] Rows in repositories of their own: main gains code that breaks nothing, that breaks the branch, that conflicts; main moves during the second gate; both sides change a setting
- [ ] Hand mutants of each refusal
- [ ] The cost of a second gate for merges since 2026-12-24, by the checks that become old
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
