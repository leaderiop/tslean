---
id: T-P6-699
title: "A comment in the vitest settings ends no result of a test file"
phase: P6
lane: process
status: done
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
- [x] Rows: a comment line, alone or above a row, ends no result; a time limit, an alias, a setup file and a line of a template that looks like a comment still do; each is red without the change or with a mutant of it
- [x] Our own settings: what is left out is names of test files and comments, and nothing else
- [ ] It lands together with T-P6-684 and T-P6-693, which end the results anyway
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T13:27Z · obj-O7-rev-421 · claimed → review, on T-P6-684 and T-P6-693, base e1a5e8369
- Did: `settingsText` (`scripts/lib/test-record.mjs`) leaves out the lines that hold nothing but comments. The parser of rolldown, which vitest brings with it, says what a comment is.
- Decisions: a comment that begins with `@` or `#` may be one for a tool (`@ts-expect-error`, `@vitest-environment`, `@__PURE__`, `# sourceMappingURL`) and counts. A line for eslint does not: no run reads it. A comment behind code counts, and so does the whole of a text that does not parse.
- On real commits, over all 1,194 test files: from 50884073b to 692be4810, the two commits of the second run of `translate`, 2 files get another settings text, `noted-extractions-traced` and `vitest-projects`, which the two new rows name; before, all did. From `main` before T-P6-452 to 50884073b (a new setup file) all 1,194 do, as they should.
- Acceptance on 5b9696dee: the twelve changed test files of the three tasks whole, not below a gate, 743 of 743. Gate parts `static-steps`, `guards`, `source-rows`, `documents`, `source-readers`, `test-lists` green. `plan-state` was red: the `touches` on `main` did not have `scripts/test-record.mjs`, `tests/declared-inputs.test.ts` and `tests/test-reuse.test.ts`; they are there now.
- `gate.mjs --only script-tests`, the same files and their neighbours below a real gate process, was still running when this was written.
- Probes: eight hand mutants of the final form. Red: errors of the parser ignored; comments for a tool left out; each line with a comment left out; blanks count; the start of a comment ignored; the change taken out; one kept answer for all texts. The end of a comment ignored lived; the row "code behind a comment" is for it, and it is red now.
- `tests/test-reuse.test.ts`: the row "the settings" changed them with a comment. It adds a line of code now, and a new row says that a comment keeps the results.
- Not run: the whole suites of the packages, `pnpm check`, any Stryker run (D-21).
- Open: an empty line outside a comment still counts, since the parser does not say where a template has one.
- Next: `test-record.mjs` is in the key of every record, so all test files run once more after the landing, for the three tasks together.

### 2026-12-30T13:27Z · obj-O1-rev-262 · review → done
- **Did:** read the whole change and approved it. A comment line no longer counts in the key that all test files share.
- **Probe of my own:** 4,089 real texts, among them 486 versions in history of `vitest.config.ts`, `check-profile.mjs` and `stress-lane.mjs`, and every .ts and .mjs file of the repository without `fixtures/generality`. The syntax tree without the 95,035 lines left out is the same as with them, each time. Two texts do not parse and stayed whole.
- **Read, not tried:** a test that reads `vitest.config.ts` itself still depends on its raw text, since that read stands in its trace.
- **Limit:** a `/// <reference>` line counts as a comment and is left out. It changes types only, and vitest checks none.
- **Run by me on 5b9696dee**, the head that holds T-P6-684, 693 and 699: the twelve touched test files and `gates-on-the-repository`, 751 of 751; `static-steps`, `guards`, `source-readers`, `source-rows`, `test-lists`: 0.
- **By the author, not repeated by me:** the hand mutants. None by me.
- **Still running when this was written:** the author's `gate.mjs --only script-tests` on 5b9696dee. If it is red, this `done` does not hold until the cause is known.
- **Not run:** `pnpm check`, a whole gate, `--long` on this base. Whole suites: in the gate.
- **Valid for:** 702972cec, and a move of it whose range-diff shows only "=" outside of plan files.

### 2026-12-30T13:52Z · obj-O7-rev-421 · done → done, repair of two reds of `script-tests` on 5b9696dee
- `tests/test-reuse-commands.test.ts`, 8 of 11 rows: the parser was looked up through `vitest/package.json`, which the vitest of the small tree does not export, and the error ended the command. It is looked up through `vitest` now. Where it cannot be loaded, the whole text counts, comments too, and one line says so; that ends more results, never fewer. A row holds it, with a tree that has no vite.
- `tests/test-record.test.ts`, "a local socket by its place here": the cause is seen, not suspected. The path of a local socket has room for 108 characters. With a TMPDIR of 79 characters the path in the row has 108 and it is green, with 80 it has 109 and it is red. In my gate run it had 111, of which `<worktree>/.tmp/tsl-measure-<pid>-XXXXXX/tmp` took 82.
- So the folder of a run alone is `<worktree>/.tmp/tm<pid>-XXXXXX/t` now, 12 characters shorter. That helps every test that makes a socket, but not in a worktree with a long name (one has 64 characters). The row therefore asks for a path that does not hold the name of the tree; it is green with a TMPDIR of 95 characters.
- Folders `tsl-measure-*` that a killed run left behind before this are not removed by `pruneRuns` any more.
- Acceptance: `test-reuse-commands` whole, 11 of 11 old rows green; the new row was red there, since `NODE_PATH` of the shim showed it our vite, and is green after its repair, run by its name. The rows of `test-record`, `test-reuse-during` and `test-reuse-modules` on settings, folders and sockets: 78 of 78. `check-test-types` ok.
- Not run by me: the neighbours whole, and `script-tests` below a gate; my run of it on 5b9696dee was stopped after these two reds.

### 2026-12-30T14:05Z · obj-O1-rev-262 · done → done, the repair 87da1e71b is reviewed
- **Settles** the open run named in my entries in T-P6-684, 693 and 699: it was red, the cause is known, and 87da1e71b repairs it. The three are `done` again with it.
- **What my first review missed:** I had run the touched files alone. `test-reuse-commands` uses `test-record.mjs` without being touched; I saw its 8 red rows on 1bd075ff4.
- **Read:** the whole difference. Without the parser more results end, never fewer. The new folder name `tm<pid>-` is used by nothing else here, and `pruneRuns` removes such a folder only when its process is gone.
- **Run by me on 87da1e71b, not below a gate:** 18 test files around `test-record.mjs`, 841 of 841; `static-steps`, `guards`, `source-readers`, `source-rows`, `test-lists`: 0.
- **Not run by me:** `test-reuse-commands` and `kept-results` on this head, and `script-tests` below a gate. Landing place 2 runs them on its joined head, and the `done` rests on their being green there.
- **Open:** folders `tsl-measure-<pid>-*` of runs killed earlier stay in the worktrees until somebody removes those whose process is gone.
