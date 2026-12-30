---
id: T-P6-689
title: "test-reuse-commands.test.ts has a key again: its list names the script that it starts"
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/lib/declared-inputs.mjs"
  - "scripts/lib/test-record.mjs"
  - "scripts/check-gate-readers.mjs"
  - "scripts/tests-of-packages.mjs"
  - "tests/gate-readers.test.ts"
  - "tests/tests-of-packages.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-689 — test-reuse-commands says what it reads

> **Filed 2026-12-30T03:21Z under PROTOCOL §16** (O3) by obj-O7-rev-421 on the coordinator's order.

## Goal
`tests/test-reuse-commands.test.ts` has a key, so that it is reused, and `check-gate-readers.mjs` can judge it.

## Why
The gate of place 2 (2026-12-30) says "NOT JUDGED": the file is green in vitest and red with every file outside its declared list spoiled. Its row about the check `script-tests` starts `scripts/tests-of-packages.mjs`, which the list does not name. So it runs in every check, about 90 s of one processor under load.

To name the script alone is not enough. It imports `scripts/check-gate-readers.mjs`, for the constant `BROKEN_LOG` alone, and that imports the table of the gate. `tests/declared-inputs.test.ts` is then red, rightly: a change of the table must not run these tests again (T-P6-622).

## Instructions
1. `BROKEN_LOG` moves to a module without the table, for example `scripts/lib/test-record.mjs`; both scripts and their tests take it from there.
2. `scripts/tests-of-packages.mjs` stands in the declared list of the file.

## Acceptance criteria
- [ ] `node scripts/test-record.mjs run tests/test-reuse-commands.test.ts` leaves a record with a key
- [ ] `tests/declared-inputs.test.ts` is green with its row of T-P6-622 unchanged
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
