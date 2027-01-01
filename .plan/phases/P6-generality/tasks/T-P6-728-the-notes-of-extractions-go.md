---
id: T-P6-728
title: "The notes of extractions, their shadow mode and their door are removed: no test is skipped by them, and every check pays for them"
phase: P6
lane: process
status: done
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
- [x] A search for the names of the removed modules and of their two logs finds nothing in `scripts`, `packages`, `tests`, `spec` and the settings
- [x] The rows about which test is run and which is reused are green without a change of what they say
- [x] For ten test files that extract: the list of the record is the same before and after, but for the removed modules
- [x] The processor time of these ten files before and after, in turn

## Out of scope
- Any new way to skip a test after a change of the front end

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T08:07Z · obj-O6 · claimed → review
- Did: removed `scripts/lib/{noted-extractions,extraction-recorder,asked-again,shadow-extractions,front-doors}.mjs` and their four test files; the hook of `extract.ts`; the line `p` of `test-record-trace.c`, which nothing else read; the fields `asked` and `rest` of a record; the command `test-record.mjs extractions`; the names in the lists of `declared-inputs.mjs`, `check-gate-readers.mjs`, `check-extract-callers.mjs`, `tests-of-packages.mjs` and `vitest.config.ts`. 23 files, 42 lines more and 1750 fewer.
- Still so before the work: no test is skipped by the notes, and T-P6-580, which would have used them, is dropped. What they could have given (told by a92d7a85af4dcdf1b): of 1736 noted runs 600 by the loose comparison and 522 by the strict one, all of them green runs.
- What the reuse of test results needs stays: `asks` (the list of the recordings a test reads), and the command `shadow <from> <to>`, which is about the reuse of tests and not about notes. The two logs in the folder of the records are not touched.
- Cost, by processor time (user and system) of `test-record.mjs measure`, ten files that extract, four runs each before and after, in turn. The value is the median:

  | File | with the notes | without |
  |---|---|---|
  | `smt/exponentiation` | 8.52 s | 8.39 s |
  | `smt/string-relational-comparison` | 9.22 s | 8.69 s |
  | `cli/analyze-bigint` | 7.85 s | 7.67 s |
  | `cli/analyze-call-of-another-module` | 8.61 s | 8.65 s |
  | `cli/main` | 10.27 s | 9.66 s |
  | `cli/score-definition` | 15.64 s | 15.21 s |
  | `differential/for-of-head` | 12.35 s | 11.59 s |
  | `translate/nonnull-in-chain` | 11.85 s | 11.16 s |
  | `translate/rest-params` | 12.74 s | 12.46 s |
  | `translate/uncalled-local-function` | 18.04 s | 17.27 s |
  | sum | 115.1 s | 110.7 s |

  That is 4 % less, some 0.4 s a file. The runs of one file differ by more than that (up to 4 s), so the sign is likely (nine files of ten) and the size is rough. T-P6-520 had measured 0.7 % for small files and 0.1 % for heavy ones. A whole check was not measured with and without.
- The lists of the records of these ten files: nothing new in any of them. Gone are `extraction-recorder.mjs`, `recorded-program.ts`, which only the recorder loaded there, and places where a file was looked for (`.tmp`, `packages/package.json`, module folders; for `analyze-call-of-another-module` also the endings that `recorded-program.ts#EXTENSIONS` tries). No file whose content a test reads is gone but these two. The fingerprint of the scripts differs, as it must: every record ends with this task.
- Acceptance: the search for the names in the tracked files outside `.plan`, `spec/CHANGES.md` and `reports` → nothing. The 18 touched test files → exit 0, 821 passed. Rows about which test is run or reused keep what they say; where a row took a removed file as its example it takes `tests/recorded-tsir-faults.test.ts`. `documents`, `static-steps`, `guards`, `source-readers`, `source-rows`, `test-lists` of the gate → green.
- Tree: 73eecf11611c999002bcb7db4fa6c87c0a238e17; base 05ed5945b
- Baseline-only: no
- Probes: none; the task only removes
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: commit fa3748b1a
- Deviations: none
- Open: the suites were not run whole; they come from the gate. It may land only after the coordinator has answered the proposal of a92d7a85af4dcdf1b about the reuse of tests, one form of which would need the notes.
- Next: it ends all records, so it goes with T-P6-502 and T-P6-230 + 236.

### 2027-01-01T08:21Z · obj-O6 · review → review
- The open point above is answered: the coordinator has dropped the form of test reuse that would have needed the notes. The task may land when it is accepted, in the round with T-P6-502 and T-P6-230 + 236.

### 2027-01-01T10:59Z · obj-O1 (reviewer) · review → done (2aef30b34)
- **Read:** every edit outside the deleted modules and tests. No condition on which test runs or is used again changes. The removed names are gone outside `.plan`, `spec/CHANGES.md`, `spec/changes` and `reports`. The last commit, 2aef30b34, I have only read: a comment, and `resolveImport` is exported no longer.
- **Run by me on 7064cbb41:** `tests-of-packages`, `vitest-projects`, `declared-inputs` and `check-extract-callers`, green; `test-record`, 260 of 260.
- **Not checked by me:** the table of processor times (115.1 to 110.7 s) and the lists of the ten records.
- **Suites: run by landing place 2, not by me,** on 039dde16b (main ee4b98b33 with T-P6-487, 502, 728, 230 and 236), as the place reported it at 11:58 local time: front 406 files, 23,666 tests, cli 128 files, 3,125 tests, drt 51 files, 1,114 tests and 1 skipped, all green. translate 464 files with one red test, which is of T-P6-236. `changed-built-in-table` and `cli/drt.test.ts` were red on time limits at a load of 99 to 126 and green when repeated alone. `tests/heavy-queue.test.ts` was red on a count of the idle processor and was being repeated.
- **Not ended when I wrote this:** the script tests and some script checks of that gate. The place merges only when they are green. They matter here, since this task changes scripts.
- **A flake, older than this task, as the place reported it:** `tests/test-record.test.ts:541`, "the program that it runs is read", was red once on 3fdca77b4 at a load of about 105: the row starts `sleep 1`, and `/proc/<pid>/exe` was gone when it was read. Green twice when repeated.
- **Nobody ran** a whole `pnpm check` or mutation tests for this task.
