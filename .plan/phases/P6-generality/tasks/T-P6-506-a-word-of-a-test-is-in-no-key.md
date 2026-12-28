---
id: T-P6-506
title: "The word that each command of a test gets is in no key of a recorded result"
phase: P6
lane: process
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-28T12:12Z
size: S
priority: normal
depends_on: [T-P6-486]
human_gate: null
touches:
  - "scripts/lib/record-key.mjs"
  - "scripts/lib/step-record.mjs"
  - "tests/run-command.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-506 — A word of a test is in no key

> **Filed 2026-12-28T12:12Z under PROTOCOL §16** by obj-O7-rev-421, a slice of T-P6-495 as a task of its own, because the gate lands only a task that is `done`. Reviewer: a1633c41cdf09db76.

## Goal
Two runs that differ only in `TSL_TEST_COMMAND` have the same key, for a check step, a test file and a suite.

## Why
`runCommand` gives each command `TSL_TEST_COMMAND` with a new value. `scripts/lib/step-record.mjs` put every `TSL_` variable into its key (but for `SCHEDULING`), and `scripts/lib/record-key.mjs` nearly every variable (but for `SESSION_ENV`). So a program that a test starts through the helper never meets its own record.

## Instructions
1. Both scripts leave the variable out of the key. The run still gets it: by it the helper finds what a killed command had started, so it is no part of `SESSION_ENV`.
2. The change ends every record once, as T-P6-493 does. Both land in one gate or directly one after the other (the coordinator's order).

## Acceptance criteria
- [ ] Two runs that differ only in `TSL_TEST_COMMAND` have the same key in both scripts, and a test that is run under a record still ends what a killed command had started
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
