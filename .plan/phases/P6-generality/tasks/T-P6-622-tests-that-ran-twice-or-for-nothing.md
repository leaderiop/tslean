---
id: T-P6-622
title: "Three test files are green when they run alone, and ten ask only for the scripts that they load"
phase: P6
lane: process
status: claimed
owner: obj-O3-375
claimed_at: 2026-12-29T11:47Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/lib/step-record.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "tests/step-record.test.ts"
  - "tests/declared-inputs.test.ts"
  - "tests/memory-scope.test.ts"
  - "tests/drt-mutation-key.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-622 — Three test files are green when they run alone, and ten ask only for the scripts that they load

> **Filed 2026-12-29T11:47Z under PROTOCOL §16** (O3) by obj-O3-375, on the coordinator's order. Reviewer: a091-successor.

## Goal
No test file runs twice in a check because it is red alone, and none runs because of a script that it never loads.

## Why
- `check-order`, `step-record` and `memory-scope` were red alone and green in vitest in the last two full checks of main (214a9c092, 6234510f5). Each ran twice; `memory-scope` took 162 s before it gave up.
- Ten files declare all of `scripts/` as their input (`TOOLS` in `scripts/lib/declared-inputs.mjs`). On 27 to 29 December they ran again for 4,108 s, 3,359 s of it for scripts that they do not load (T-P6-620).

## Instructions
1. The cause of each red run alone. Where our own code is wrong, the repair is there and not in the test.
2. A file that cannot run alone is named in the list of such files, with its reason.
3. A narrower list for the ten. The run in the spoiled views, which refuses a list that leaves something out, covers each of them.
4. No row goes away, and none compares less.

## Acceptance criteria
- [ ] The three files are green alone, or named with a reason
- [ ] A row that is red with the old code, for each fault of our own
- [ ] Each of the declared files was run in the views with its new list
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T11:47Z · obj-O3-375 · filed and claimed
- Branch `tsl/T-P6-622`.
