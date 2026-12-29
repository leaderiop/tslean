---
id: T-P6-580
title: "A test file whose noted extractions all give the same is skipped after a change of the front end, if the shadow mode shows no miss and it saves enough"
phase: P6
lane: process
status: claimed
owner: obj-O2
claimed_at: 2026-12-29T15:29Z
size: M
priority: normal
depends_on: [T-P6-520]
human_gate: null
touches:
  - "scripts/lib/front-doors.mjs"
  - "scripts/lib/noted-extractions.mjs"
  - "scripts/lib/shadow-extractions.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/test-record.mjs"
  - "tests/noted-extractions.test.ts"
  - "tests/shadow-extractions.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-580 — The skipping, after the shadow mode

> **Filed 2026-12-29 under PROTOCOL §16** (O3) by obj-O3-rev-409, on the coordinator's order: the second half of T-P6-520, which ends with the shadow mode landed. Reviewer: obj-O3-375.

## Goal
It is known from real changes whether the noted extractions may stand for a test file, and what that saves. Only if both answers are good, such a file is skipped.

## The stop
**A single miss without a repaired cause means no skipping.** A miss is a file for which the extractions would have stood and which was red, or had other counts. A repair of the rule starts the 50 changes again. One wrong "would have stood" of the looser rule (`write.ts` beside the doors) puts the strict one in its place.

## Instructions
1. **Collect.** `node scripts/test-record.mjs extractions` reports what the checks and gates have written down. At least 50 different changes of the front end, and at least one day of landings, without a miss. An `open` file (red, and its run does not say what its programs give) counts as a miss until its programs have been asked again.
2. **Planted mistakes.** 50 changes in which there was nothing to miss prove little. Take about 20 mistakes in the front end that a test outside `packages/front` does catch. For each: the rule would have let that test run. State which test catches it.
3. **The saving, before anything is built.** From the same rows: the processor seconds of the files that would have been skipped, less those of the extractions that the look-up makes. **Under 5 % of the test time of a merged change the skipping is not built,** and this task ends with its numbers.
4. **Only then the look-up,** as designed in T-P6-520: each noted program is extracted once with the front end as it is, for all files that ask for it, and the answers are kept by the name of the program and the key of the front end's sources. A record that counted this way is not written again.
5. **The control:** the noted programs asked again with the sources unchanged give the same hashes, also a request that one run makes twice.

## Acceptance criteria
- [ ] The report: 50 changes and a day of landings, the files that would have been skipped, how each of them ended, by both rules
- [ ] About 20 planted mistakes, each with the test that catches it, and the rule lets that test run each time
- [ ] The saving in processor seconds over the 50 changes, stated before the look-up is built; under 5 % the task ends here
- [ ] If it is built: a row that a noted program which is refused now, or cannot be extracted, makes the file run; and one for a changed answer
- [ ] If it is built: processor seconds and wall time of a full check after the same small change of the front end, before and after, the extractions included
- [ ] The daily check without any reuse is as it was

## Out of scope
- The front end's own tests: see T-P6-519 for the numbers

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
