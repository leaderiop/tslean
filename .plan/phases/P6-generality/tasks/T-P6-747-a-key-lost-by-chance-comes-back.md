---
id: T-P6-747
title: "A test file that lost its key by chance gets one again, and the files without a key begin beside the others"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-30T22:57Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/test-reuse.mjs"
  - "scripts/test-record.mjs"
  - "scripts/run-check.mjs"
  - "tests/test-reuse.test.ts"
  - "tests/test-reuse-commands.test.ts"
  - "packages/cli/test/walled-build.test.ts"
  - "packages/drt/test/stopped-worker.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-747 — A key lost by chance comes back, and no file waits for the second half

> **Filed 2026-12-30 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order.

## Goal
The test part of a check is about as long as its longest file, not the sum of two halves, and a green run that lost its key by chance does not cost its file the key in all later checks.

## Why
Main's check of ed19a8663 (2026-12-30, 23:36) had a test part of 565 s: 245 s for the files that run alone, and only then 319 s of vitest for the 21 files that can have no key.
`packages/cli/test/walled-build.test.ts` alone took 313 s of the second half; the next one took 184 s.
- **It can have a key.** 10 of the 24 records it had then have one. 6 lost it to "looks behind mounts at a file whose place here is not known", which looks like a race with a folder that goes away.
- **One such loss stays.** While the text of the test file is the same, `lookUp` answers with the reason, and the file goes to vitest, where no record is made. `two-numbers.test.ts` (46 s) is there for one old compiled file.
- **The halves** are from T-P6-375: vitest starts last because a file that was red alone joins its list.

## Scope
1. Look first whether memory is a reason for the halves too (git log, T-P6-375, T-P6-587). If so, the files of both halves go through one queue with their measured memory, and do not all start at once.
2. The files that are known to have no key begin beside the others. One that was red alone still goes to vitest afterwards.
3. A green run whose reason can be chance is no reason to leave the file to vitest: it runs alone again.
4. The race of `walled-build`: show it before it is repaired. If a folder of ours is removed, repair the test rather than allow the reason.
5. `stopped-worker.test.ts` (78 s, "connects"): look at the cause; repaired here only if it is a line or two.

## What applies
- A second run alone is only for a lost key of a **green** run. A red file never runs a second time by this rule.
- A record is made only from a run that was itself traced whole.
- The files that list processes, read the load or ask git stay as they are.
- `scripts/lib/test-reuse.mjs` is in no key. Nothing that is in every key changes here.

## Acceptance
- [ ] Why the halves are apart, with the commit
- [ ] The race shown, and its repair
- [ ] Rows: a green run with a reason of chance runs alone again and leaves a key; a lasting reason does not; a red file does not run again by this rule; the files without a key begin beside the others and stay under the limit of memory; a file red alone still goes to vitest
- [ ] The clock of the test part of a check of main beside the calculated gain. Less than half of it: it does not land
- [ ] `pnpm check` exits 0

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
