---
id: T-P6-728
title: "The notes of extractions, their shadow mode and their door are removed: no test is skipped by them, and every check pays for them"
phase: P6
lane: process
status: claimed
owner: obj-O6
claimed_at: 2027-01-01T07:20Z
size: S
priority: normal
depends_on: [T-P6-720]
human_gate: null
touches:
  - "scripts/lib/noted-extractions.mjs"
  - "scripts/lib/extraction-recorder.mjs"
  - "scripts/lib/asked-again.mjs"
  - "scripts/lib/shadow-extractions.mjs"
  - "scripts/lib/front-doors.mjs"
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/test-record-trace.c"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "scripts/test-record.mjs"
  - "scripts/tests-of-packages.mjs"
  - "scripts/check-extract-callers.mjs"
  - "scripts/check-gate-readers.mjs"
  - "packages/front/src/extract.ts"
  - "vitest.config.ts"
  - "tests/noted-extractions.test.ts"
  - "tests/noted-extractions-traced.test.ts"
  - "tests/shadow-extractions.test.ts"
  - "tests/front-doors.test.ts"
  - "tests/test-record.test.ts"
  - "tests/declared-inputs.test.ts"
  - "tests/tests-of-packages.test.ts"
  - "tests/vitest-projects.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-728 — The notes of extractions go

> **Filed 2026-12-30 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order: what T-P6-520 and T-P6-634 brought is not used, since T-P6-580 is dropped.
> **Only with a round that ends all records anyway.** Not for round 3.

## Goal
A run of a test notes no extraction, and the code for it is gone. Which test runs and which is reused is decided as before.

## Instructions
1. Remove what makes the notes (the option of `noteInto`, the recorder), what reads them, the shadow mode with its two logs, the command `test-record.mjs extractions`, and the part of `extract.ts` that exists only for them.
2. `test-record-trace.c` tells of each process whether it opened the front end (the line `p`). Take that out only when nothing else reads it.
3. Look before each removal who else uses it: `check-extract-callers.mjs`, `declared-inputs.mjs` and `tests-of-packages.mjs` name these modules. What guards something else stays, and so does its row.
4. The two logs in the folder of the records (`extractions.jsonl`, `extraction-checks.jsonl`) are not deleted by a script.
5. Take the names out of the lists in `vitest.config.ts` and in the tests that hold these lists.

## Acceptance criteria
- [ ] A search for the names of the removed modules and of their two logs finds nothing in `scripts`, `packages`, `tests`, `spec` and the settings
- [ ] The rows about which test is run and which is reused are green without a change of what they say
- [ ] For ten test files that extract: the list of the record is the same before and after, but for the removed modules
- [ ] The processor time of these ten files before and after, in turn

## Out of scope
- Any new way to skip a test after a change of the front end

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
