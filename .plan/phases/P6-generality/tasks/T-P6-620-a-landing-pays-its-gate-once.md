---
id: T-P6-620
title: "A landing pays its gate once: more than half of the gates' processor time repeats a check that the same agent had run within six hours"
phase: P6
lane: process
status: claimed
owner: obj-O3-375
claimed_at: 2026-12-29T11:28Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "tests/gate.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-620 — A landing pays its gate once: more than half of the gates' processor time repeats a check that the same agent had run within six hours

> **Filed 2026-12-29T11:23Z under PROTOCOL §16** (O3) by obj-O3-375, from the measurement of T-P6-378 (`.plan/reports/P6-speed-measure.md`): the largest remaining cause of a missed row of D-33's target.

## Goal
The processor time that the gates spend on checks run again for the same landing falls by half. What lands is still a tree that its gate has judged.

## Why
27 December 12:00 to 29 December 12:00, read from the agents' transcripts: 2,308 checks of gates, 734,150 processor seconds, twice as much as the checks of main. 1,551 of them were the same check by the same agent within six hours: 421,009 s, 57 % of the gates and about 38 % of all test time around a merge. 77 % of that came after a green run, with a rebase and an edit (or a commit) between the two. Of these runs 64 of 1,163 were red (5.5 %), so they are not useless, and none may simply go away.

## Instructions
1. **First the reason, no code.** For at least 30 such pairs: which test files ran in the second run, and whether their inputs were changed by the branch itself, by what main had gained, or by both. The records hold this (`whyNoRecord`). The numbers above only say what lay between.
2. For the red ones: would the check of main have been the first to see it, or did the edit of the agent cause it?
3. Then the repair with the largest share. Candidates: a rebase that is not yet the landing runs no suite; several branches share one gate; a review that changes only the task file asks for nothing.
4. If the reason is mostly the branch's own edits, the time is honest work: end the task with its numbers.

## Acceptance criteria
- [ ] The table of instruction 1, and the share of each reason in processor seconds
- [ ] No tree lands that its gate has not judged; a row holds it
- [ ] The same two days' measure after the repair, beside the numbers above
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T11:28Z · obj-O3-375 · todo → claimed, on the coordinator's order
- **The rule for any repair:** no red may be lost. After a rebase a check is left out only where the record shows that nothing it reads has changed, the same rule as in the check of main.
- **The test set:** the 64 repeats that were red after a green run, with a rebase and an edit between the two. Each of them must still run under the new rule.
- **Added:** PROTOCOL says that an agent claims a task when it starts to work on it, not in advance.
- First instruction 1, the reasons; no code before them. Branch `tsl/T-P6-620`.
