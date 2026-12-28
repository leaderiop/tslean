---
date: 2026-12-28
task: T-P6-453
---

CCR-EL-480 — T-P6-453 (process): each change of the specification has a file of its own. Until now every task wrote its row on top of the history of `spec/README.md` and of each document it changed, and gave the revision a new number, so any two independent tasks wrote the same lines. Of the 1,382 rebases since 2026-12-20 that ended, 368 had a conflict, and 91 of these lay only in those headers. No check and no document reads the numbers. Now a change is a record in `spec/changes/`, the landing gives it a row in the table `spec/CHANGES.md`, and no document has a revision or a history in its header. Every row that was there is in `spec/changes/before-records.md`, byte for byte (`scripts/spec-changes-compare.mjs`), and that file is closed.

## spec/README.md

The header points to the table of the changes in place of its revision, its date and its rows. The table of the first hundred changes in the text stays.

## spec/process/definitions-of-done.md

Gate 4 (`check-ccr`) reads the records and the closed history as the register.

## spec/process/requirement-id-scheme.md

§2 and row 6 of §4: a `CCR-EL-NNN` is a file in `spec/changes/`.
