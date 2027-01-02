---
id: T-P6-872
title: "The clean-up after a test file is not red because the disk is busy"
phase: P6
lane: process
status: claimed
owner: obj-O6
claimed_at: 2027-01-02T05:21Z
size: S
priority: normal
depends_on: [T-P6-869]
human_gate: null
touches:
  - "packages/cli/test/support/verify-run.ts"
  - "packages/front/test/support/written-files.ts"
  - "packages/cli/test/kept-library.test.ts"
  - "packages/front/test/another-program.test.ts"
  - "packages/front/test/unlinked-names.test.ts"
  - "tests/step-record.test.ts"
  - "tests/support/removed-at-end.mjs"
  - "tests/support/removed-at-end.d.mts"
  - "tests/removed-at-end.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-872 — A limit on the clean-up is a limit on the disk

> **Filed 2027-01-02 under PROTOCOL §16** (O3) by obj-landing-2, by order of the coordinator.

## Goal
A test file whose rows are all green does not turn red because removing its temporary folders took long. A removal that stands still, or that fails, is still seen.

## Why
The hooks that remove folders have the 120 s of the clock that `vitest.config.ts` gives each hook (`hookTimeout`). That measures how busy the disk is, and says nothing about the program. It is the same kind of fault as the one that T-P6-869 repairs for commands.

**The reds of the two files by a limit**, from the kept outputs (`~/.cache/tslean/test-record/red-outputs`). None of them has a failed expectation:

| File | Red outputs by a limit | With the hook over 120 s | With a row over its own limit |
|---|---|---|---|
| kept-library | 11 | 2: 41328283f, f4ced6b6d | 10 (600 s) |
| another-program | 5 | 2: 558ccd42a, f4ced6b6d | 5 (120 s) |

- At f4ced6b6d all 13 rows of kept-library were green; the hook alone made the file red.
- Four of the five of another-program are of 1 January (b337c859f, 558ccd42a, 7f6bcc7f3, 37ec78530). Only 558ccd42a has the hook; the other three are rows.
- The hook of kept-library removes about 10,400 files, 1.1 GB (counted by a472f874521f06b62).
- On 2 January at 05:58, with several test runs writing and without the recorder, writing 4,000 small files took 12.2 s and removing them 4.5 s.
- f4ced6b6d ran with a new recorder (T-P6-855) that makes removals slower beside busy threads. Its part in those two reds is not settled. The other two hooks had the old recorder.

## Instructions
1. List every hook of a test file or helper that removes folders under the limit of the clock. The touches name what was red; widen them on main before changing more.
2. Take that limit away from the removal, in one helper that all of them use. A higher number is not a repair. Standing still, and an error of the removal, stay visible.
3. Say what the rows of another-program spend their time on that were red by their own 120 s. They work in the process of the test, so T-P6-869 does not help them. If they need another repair, file it.

## Acceptance criteria
- [ ] A row: a removal that is slow but goes on does not turn a green file red
- [ ] A row: a removal that stands still, and one that fails, are reported
- [ ] No limit of the clock was raised
- [ ] The rows of another-program have their answer (step 3)
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The speed of the disk, and who writes to it at the same time.
- The recorder (T-P6-855).
- The row of kept-library over its 600 s.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-02T05:21Z · obj-O6 · claim
- By the coordinator's word. Base: 93f168498, which has T-P6-869. Reviewer: a92d7a85af4dcdf1b.
- Order of the coordinator: first count what is removed and whether it has to be removed in a hook at all; no higher number; nothing stays behind after a run, a red or an ended one included; a real hang is found, by a row that shows it. The recorder is not touched.
