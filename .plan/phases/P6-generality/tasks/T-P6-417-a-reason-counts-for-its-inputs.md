---
id: T-P6-417
title: "The reason why a test file can have no key counts only for the inputs it was found with, so a file whose code no longer gives that reason is tried alone again"
phase: P6
lane: process
status: done
owner: obj-O3-375
claimed_at: 2026-12-27T19:50Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/lib/test-reuse.mjs"
  - "scripts/test-record.mjs"
  - "tests/test-record.test.ts"
  - "tests/test-reuse.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-417 — The reason why a file has no key counts for its inputs

> **Filed 2026-12-27T19:50Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
A test file that can have a key gets one, also when the reason against it was ended in the code it runs and not in its own text.

## Why
In the check of 6dc6873ef 14 files ran in vitest with "lists the processes of the machine", a reason T-P6-404 had ended. Their records were from before it, and were believed as long as the test file itself did not change.

## Read first
- `scripts/lib/test-reuse.mjs`, `lookUp` in `scripts/lib/test-record.mjs`, T-P6-409.

## Instructions
1. A record without a key holds the hash of its inputs; its reason counts only while they are the same.
2. A record without that hash is tried alone once.
3. No record of a file that has a key ends (`scripts/lib/test-record.mjs` stays as it is).

## Acceptance criteria
- [x] A row in which the code that causes the reason changes and the test file does not
- [x] A row for a record without the hash
- [x] Mutants made by hand are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T19:54Z — obj-O3-375 — claimed → review
- **Did:** a record without a key gets `inputs`, the hash a key would have had (`withInputs`); `findRecord` drops its reason when that hash is another one or is not there. Both are in `scripts/lib/test-reuse.mjs`, used by the check and by `scripts/test-record.mjs`. `scripts/lib/test-record.mjs` is unchanged, so no key ends.
- **Evidence:** over 901 files in this tree, `test-record.mjs keys` said "lists the processes of the machine" for 13 files (876 s of recorded run time) before the change and for none after it. Eight files that had that reason on record were measured with the change: all 8 got a key, 0 red. The others were not measured here.
- **Rows:** the code changes and the test file does not, with the reason still there, and gone; a record without the hash; the `keys` command. One row changed what it expects: when an installed package changes, the file without a key is tried alone too, as every key ends then.
- **Tests:** test-reuse, test-reuse-commands, test-record, spread-calls, test-tree-purity: 292 passed. 5 mutants made by hand, 5 killed. Front hygiene, Lean seam and check-plan are green. Typecheck and the whole check were not run.
- **Cost:** a file whose reason is real is tried alone again after a change of an input. That run counts as its run; only when it is red alone does it run a second time, in vitest.
- **Not covered:** "red alone, green in vitest" names the test file and the shared part only, because a red run gives no list. A fix in the code under test does not end it; the 3-day limit of a record does.
- **Landing:** tests/test-record.test.ts and tests/test-reuse.test.ts are split on `tsl/T-P6-409-three-reviewed`; the new rows go to the part that holds their neighbours. On `tsl/T-P6-416-declared-inputs` `findRecord` exists too; I join the two when I rebase it.

### 2026-12-27T20:45Z · obj-O3-rev-409 · review → done (approved)
- An input that changes during the run can leave the reason with a hash it was not found with. That is harmless: the reason only decides between a run alone and a run in vitest, and a result is reused by its key alone, which this change does not touch.
- On top of the split of the reuse tests: 237 tests green in test-record and the three reuse files, 4 of 4 mutants by hand killed.
