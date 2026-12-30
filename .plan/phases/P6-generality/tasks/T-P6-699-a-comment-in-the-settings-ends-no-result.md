---
id: T-P6-699
title: "A comment in the vitest settings ends no result of a test file"
phase: P6
lane: process
status: claimed
owner: obj-O7-rev-421
claimed_at: 2026-12-30T12:40Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/test-record.mjs"
  - "tests/test-record.test.ts"
  - "tests/test-reuse.test.ts"
  - "tests/test-reuse-commands.test.ts"
  - "tests/test-reuse-during.test.ts"
  - "tests/test-reuse-modules.test.ts"
  - "tests/support/settings-left-out.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-699 — A comment in the settings ends no result

> **Filed 2026-12-30T12:40Z under PROTOCOL §16** (O7, O3) on the coordinator's order.

## Goal
A line that only sorts a test file into a project ends the results of that file and of no other, also when a comment says why it stands there.

## Why
The key of a test file holds the text of `vitest.config.ts` and of the modules it loads (`settingsText`). A row of a list already counts only for the file it names. A comment counts for every file.

Commit b8d7a2702 (T-P6-691) added two rows and one comment line. `packages/translate` had run whole at 50884073b (11:37Z, 2026-12-30), which was right: T-P6-452 gives every test file a new setup file. It ran whole again at 692be4810 (12:27Z). The settings texts of these two commits, without the rows of other files, differ in that comment line only. Landing place 2 measured the second run: "419 × the settings changed", 2,384 s of processor time for `translate`. `front` (4,960 s) and `cli` (7,320 s) have the same line in their keys.

Since 2026-12-24, 279 commits touched `vitest.config.ts`, `check-profile.mjs` or `stress-lane.mjs`. For an ordinary test of `translate`, 13 of them changed the text: 9 in code, 4 in comments only (b8d7a2702, 291bd481b, 04d72aa2e, 073a4136f), none by rows alone.

Not taken: a key of the settings computed for each file from the loaded configuration. It has to say what functions and plugins are (the sequencer, the tags, the watch triggers), and what it does not see would keep a result that is wrong. Of the 9 changes in code, those looked at concern all files or all but the scenarios.

## Instructions
1. `settingsText` leaves out a line that holds nothing but comments. The parser that vitest brings with it says what a comment is, so a line of a template or of a string counts. So does a comment behind code, one for a tool (it begins with `@` or `#`), and the whole of a text that does not parse.
2. The view of a declared test file is made from the same text, so it sees what its key holds.

## Acceptance criteria
- [ ] Rows: a comment line, alone or above a row, ends no result; a time limit, an alias, a setup file and a line of a template that looks like a comment still do; each is red without the change or with a mutant of it
- [ ] Our own settings: what is left out is names of test files and comments, and nothing else
- [ ] It lands together with T-P6-684 and T-P6-693, which end the results anyway
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
