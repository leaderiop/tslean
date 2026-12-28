---
id: T-P6-453
title: "Independent spec changes conflict because each writes the next revision number and a row at the same place: one file per change record and per fixture row, numbers and order made by the landing"
phase: P6
lane: process
status: claimed
owner: obj-O3-rev-409
claimed_at: 2026-12-28T00:19Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - ".harness/02-spec-writing/README.md"
  - ".harness/10-cross-cutting/change-control.md"
  - ".plan/PROTOCOL.md"
  - "features/README.md"
  - "fixtures/README.md"
  - "scripts/check-plan.mjs"
  - "scripts/check-steps/10-plan-lint.mjs"
  - "scripts/g2-pack.mjs"
  - "scripts/gate.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/spec-changes.mjs"
  - "scripts/maintenance-dashboard.mjs"
  - "scripts/run-check.mjs"
  - "scripts/spec-changes-compare.mjs"
  - "scripts/spec-changes.mjs"
  - "scripts/with-main-lock.mjs"
  - "spec/CHANGES.md"
  - "spec/README.md"
  - "spec/behaviors/001-tslean-foundation.md"
  - "spec/behaviors/002-p0-extract-pipeline.md"
  - "spec/behaviors/003-claim-levels.md"
  - "spec/behaviors/004-tier1-ownership.md"
  - "spec/behaviors/005-p2-translation.md"
  - "spec/behaviors/006-p4-drt.md"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/changes/**"
  - "spec/components/001-effect-adapter-matrix.md"
  - "spec/components/002-effect-ir-v1.md"
  - "spec/components/003-lean-core-library.md"
  - "spec/components/004-source-maps.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/006-jsnum-semantics.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/010-smt-analyzer.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/012-jsstring-semantics.md"
  - "spec/components/013-tsl-report.md"
  - "spec/components/014-jsarray-semantics.md"
  - "spec/components/015-jscollections-semantics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/invariants.md"
  - "spec/process/definitions-of-done.md"
  - "spec/process/requirement-id-scheme.md"
  - "spec/scripts/check-ccr.mjs"
  - "spec/subset/001-supported-subset-v0.md"
  - "spec/subset/002-supported-subset-v1.md"
  - "spec/traceability.md"
  - "spec/urs.md"
  - "tests/check-plan.test.ts"
  - "tests/gate.test.ts"
  - "tests/support/gate-world.ts"
  - "tests/spec-changes.test.ts"
  - "tests/with-main-lock.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-480
---

# T-P6-453 — Spec changes that do not conflict

> **Filed and claimed 2026-12-28T00:19Z under PROTOCOL §16** by obj-O3-rev-409, on the coordinator's order. **No code before the coordinator has answered the design note.**

## Goal
Two branches with independent changes of `spec/` or independent new fixtures never conflict, and no text is lost by the change of form.

## Design note

### 1. What it costs today
The branch reflogs keep every finished rebase. All 1,382 since 2026-12-20 were made again, each as one merge (`git merge-tree`), and each conflicting block was looked at.

| | Rebases |
|---|---|
| finished since 2026-12-20 | 1,382 (321 branches) |
| with a conflict | 368 (157 branches) |
| — only in history rows and revision numbers of `spec/` | 91 |
| — only in new rows of `fixtures/README.md` | 102 |
| — only in these two together | 21 |
| **gone with this task** | **212 of 368, 58 %** |
| left | 156, of them 13 only in the list of test files in `vitest.config.ts`, 17 only in generated files |

By file: `spec/README.md` is in 190 conflicts and `fixtures/README.md` in 165, then `008-tsl-diagnostics.md` 43, `009-drt-encoding.md` 26, `007-ownership-tier1.md` 26, `005-tsir-v0.md` 16, `013-tsl-report.md` 13. In `spec/README.md` every conflicting block is history. 68 of the 157 branches would have had no conflict at all.

Limits: a rebase that was given up is in no reflog. A real rebase goes commit by commit and stops more often than one merge. A branch that carried an old copy of another branch counts here as a conflict of content.

### 2. Who reads the numbers
- **A revision number: nobody.** No script, check-step or test reads a `Revision` or `Effective Date` row. `.harness/` asks for a check that the header equals the last row (CC-P8, SPEC-P3); it was never written.
- **The register in `spec/README.md`: four scripts,** for the ids `CCR-EL-nnn` only: `spec/scripts/check-ccr.mjs` (each cited id is registered, each registered id is cited), `scripts/check-plan.mjs` (highest number, and which task owns one), `scripts/maintenance-dashboard.mjs` (new ids per commit), `scripts/g2-pack.mjs` (a count).
- **The rows of `fixtures/README.md`: nobody.**
- **References in prose** to "revision 1.nn": 774 in `spec/` (six outside history rows), 434 in `.plan/` and `.tasks/`, one in `packages/`. They stay true: old numbers keep their rows, word for word. New text names the CCR.

### 3. Proposal
1. **One file per change**, `spec/changes/CCR-EL-nnn.md`: front matter with the id, the date, the task and the documents; then the text for the register and one paragraph for each document. It replaces the row in `spec/README.md` and the row in each document. A second landing under the same id adds a section of its own (so far once: CCR-EL-436).
2. **The header of a document has no number and no history.** `Revision`, `Effective Date` and `Change History` become one fixed line that points to the table and is never edited.
3. **The table `spec/CHANGES.md`** has per change: number, date, CCR, task, documents, link. `gate.mjs --merge` makes it under the lock, as it makes the trackers, so no branch writes it. New records go on top in the order in which their commits land; rows that are there never move. The number goes on from the last one written by hand. It is for the eye: a branch cannot know its own, so nothing cites it.
4. **The old rows are moved, not taken apart:** all of them, grouped by document, unchanged into `spec/changes/before-records.md`. That file is closed; a check holds its sum.
5. **Fixtures:** `fixtures/provenance/<name>.md`, one per row (234 rows, 234 different paths). The folder is the list; no table is made from it. Reason for the difference: these rows have no order and nobody cites their place.
6. **Checks:** `check-ccr` reads the records and the old rows, refuses a record without a document that exists, and refuses a history row in a header. `--check` of the new script compares table and records; a branch that edits the table is refused. The table on a branch may lack the branch's own record, and only that.

Considered and left out: git order instead of a table (nothing to keep up to date, but the order would be lost outside a full clone); numbers for each document (nobody reads them, and the table filtered by document gives the order); old rows split into 350 files (more risk, no gain).

A side effect: 475 of the 528 kB of `spec/README.md` are history rows, and about the same again in the other documents. Whoever opens a document to read its rules no longer loads them.

### 4. No text is lost
- **Old history rows:** the moved lines are compared byte for byte, per document and in order, with those of the commit before.
- **The rest of each document:** the diff may hold removed history rows and the changed header lines, nothing else.
- **Fixture rows:** each new file is turned back into its row and compared with the old row byte for byte; 234 before, 234 after.
- The comparison reads both sides from git and is a script of its own, not the code that moved them. The reviewer runs it.

### 5. Open branches
About 30 change records are waiting on open branches, and they will never all be landed at once. So the move must not need that. `node scripts/spec-changes.mjs --take` runs in the worktree of a branch that stops in its rebase: where a conflicting block holds only history rows, it takes the side of `main` and writes the rows of the branch into its record; any other block it leaves to a person. The same for new rows of `fixtures/README.md`.

### 6. The moment
Directly after today's landing (heads before 14:00, merge about 16:10), before the next train is stacked: its branches have to be rebased over that landing anyway, so they meet the new form in the same rebase. Until then this branch is ready and approved, but the move itself is made by the script on the `main` of that minute, since a move made earlier would conflict with every landing. It lands alone.

### 7. To decide
1. The table made by the landing (proposed), or no table and the order from git.
2. The old rows moved whole (proposed), or split into records.
3. The rule in `.harness/` that the header number equals the last row goes, since there is no such number any more.

## Read first
- PROTOCOL §8 and §9.1, `spec/scripts/check-ccr.mjs`, `.harness/10-cross-cutting/change-control.md`, the merge of `scripts/gate.mjs`.

## Instructions
1. Wait for the answers to part 7.
2. The script, the checks and their tests, on a small `spec/` of the test's own.
3. PROTOCOL §8 and §9.1 and the two files of `.harness/` say the new form.
4. The move, by the script, at the agreed moment.

## Acceptance criteria
- [ ] Two branches, each with a new change of the same document and a new fixture, land one after the other without a conflict (row in a repository of its own)
- [ ] The comparison of part 4 is exact, and red for one changed character and for one missing row
- [ ] The conflicts of part 1 are made again with the new form: 212 are gone, or the difference is explained
- [ ] `check-ccr` refuses an unregistered id, a record without a document and a history row in a header; hand mutants
- [ ] `tests/check-plan.test.ts` before and after the text of PROTOCOL
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

## Decisions and design as built (2026-12-28)

- Two moves. `spec/` first, in this task; the fixtures are T-P6-456, after T-P6-439, because `ts-lean verify` reads "Deviates from" in `fixtures/README.md`. The fixture move
  compares the verify reports and the censuses of all projects before and after, byte for byte, besides the text of the rows.
- The landing makes the table (`scripts/gate.mjs --merge`, in the commit of the trackers), and the check holds it: one row for each file, no row
  without a file, rows never change or move. The one change a row may have is the mark that its change was taken back.
- A record that has landed stays. A revert brings a record of its own with `takes-back:`, and the check wants both.
- The rule "Revision and Effective Date equal the latest history entry" leaves `.harness/` with a record of its own, `CCR-EL-480.2.md`.
- Open branches: `--take` writes the commits of the branch again before its rebase, `--proof` compares after it. Rows that the branch edited or
  removed are not taken: a person settles them.
- `scripts/with-main-lock.mjs` ends red when its command moved `main` and a tracker is stale.
