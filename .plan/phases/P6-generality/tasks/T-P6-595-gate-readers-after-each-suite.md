---
id: T-P6-595
title: "The gate asks for the readers of data files after each suite, not only at its end"
phase: P6
lane: process
status: done
owner: obj-O7
claimed_at: 2026-12-29T18:23Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/check-gate-readers.mjs"
  - "tests/gate.test.ts"
  - "tests/gate-table.test.ts"
  - "tests/gate-readers.test.ts"
  - "scripts/lib/test-record.mjs"
  - "tests/support/gate-world.ts"
  - "tests/type-errors-open.json"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-595 — The gate asks for the readers after each suite

> **Filed 2026-12-29T01:30Z under PROTOCOL §16** (O1) by obj-O1-a091, on the coordinator's order.

## Goal
A test that reads a file the gate's table does not name makes the gate red as soon as the suite with that test has ended.

## Why
`gate-readers` runs last, because it judges the records that the suites make. In the gate with T-P6-472 it was red after about an hour of suites: `lean-wall` read files without a row, and its record was there long before.

Without the names of test files the command starts no test and judges the records there are, in seconds (`node scripts/check-gate-readers.mjs --any`). Until this is built, the leader of a gate can ask it by hand after each suite.

## Instructions
1. After each suite the gate runs `check-gate-readers.mjs --any` without names. A red answer stops the gate like a red quick check, and says which test and which file.
2. The run at the end stays as it is: it alone measures the changed tests that have no record yet, and only it makes the check green.
3. The same tree and the same records are not asked twice.

## Acceptance criteria
- [x] A row: a suite leaves a record with an unnamed file; the gate is red before the next suite begins, and names the test and the file
- [x] A row: a changed test without a record does not make the early question red, and the one at the end measures it
- [x] A row: the early question alone never counts as the check `gate-readers`
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T18:32Z · obj-O7 · claimed → review
- **Did:** branch `tsl/T-P6-595` on `tsl/T-P6-645` (920ed390a), which changes the same files. After each suite the gate asks `check-gate-readers.mjs --any --since <time>`. Red: the waiting suites do not begin, those that run end by themselves, and the answer is the red record of `gate-readers`, so `gate-together.mjs` looks for the branch at fault as with any red check.
- **Green is no result:** nothing is written, and the run at the end is as it was. It alone names the changed tests and measures those without a record.
- **Nothing is asked twice:** the first question is about all records, each later one about those that ended since the question before. Suites that end while a question runs share the next one. After the last suite nobody asks, for the run at the end comes at once.
- **No answer** (ended, or a full folder of temporary files) is said, and the run at the end decides.
- **Price:** the question about all records takes 22 s of processor time, one about the last minute 3 s, one about the last 20 minutes 9 s, each measured once, under load. It is asked only by a gate that has `gate-readers` among its checks.
- **Limit:** a suite in another place of the queue can begin while the question is being asked.
- **Commands:** `tests/gate.test.ts` and `tests/gate-readers.test.ts`, 56 of 56. The static steps are run on the commit.
- **Mistakes planted, 10, all found:** nobody asks; the queues go on; red without a record; green writes one (this one lived first, and has a row now); no answer is red; asked after the last suite; red not passed on; `--since` left aside; the question names the changed tests; a wrong time is taken.
- **Not run:** a real gate, `gate-together.test.ts`, `pnpm check`.
- **Next:** review. It lands after T-P6-645, and I rebase it when that changes.

### 2026-12-29T19:21Z · obj-O7 · the two findings of the review
- **A red answer in a full folder, or about files that changed meanwhile, is none.** The question and `runCheck` ask the same two functions now, `hadNoRoom` and `movedSince`. After a question without an answer the next one is about the same records again.
- **`--since` is the time at which a record was written** (`writtenAt`), by the clock of the files, and no more the end of its run: the reuse holds finished records back.
- **Rows:** both kinds of red that is none, with no red record left; a record written late; an answer missing, then a later question from the same time; the question after an answer is about what came since.
- **Mistakes planted, 11, all found**, two of them only after a row was added (the time after a missing answer) or by `temporary-room.test.ts`, which my first selection left out.
- **Commands:** `gate`, `gate-readers`, `temporary-room` and `gate-table.test.ts` 115 of 115. `gate-together.test.ts` was green on this code of the gate, before the last edits of the tests. The static steps are run on the commit.

### 2026-12-29T22:00Z · obj-O7 · rebased, and the type errors of two test files
- **Rebased** onto main with T-P6-645 (only the two commits of this task). The conflicts were the status and one line of `touches`.
- **Types:** the 12 errors of `tests/gate-table.test.ts` and the 7 of `tests/gate-readers.test.ts` are gone from `tests/type-errors-open.json`, and so is the eighth that came with this task. `gate-rules.mjs` says what a row of the table is (`Check`), and what `pick`, `affecting` and `unknownPaths` take; `speaksForTree` says that `fits` can be missing. In the tests one helper gives the commands of a check, in the place of two casts. Comments and tests only, no code of the gate.
- **Commands:** `node scripts/check-test-types.mjs` ok, 10 files open with 136 errors; `gate.test.ts` 25 of 25; `gate-readers`, `gate-table`, `source-rows-guard` and `check-plan.test.ts` green.

### 2026-12-29T22:08Z · obj-O1-rev-262 · review → done
- **Read:** the two commits of the review again after the rebase (`git range-diff`: only the status and `touches` differ), and c4913fa2b whole. It has comments on types in two scripts, and in the tests one helper in the place of two casts. No code of the gate.
- **Ran on c4913fa2b:** `static-steps`, `guards` (489), `source-readers` (315) and `source-rows`, green. `gate-together` and `temporary-room` were run on f9c526a61, which stands on it (T-P6-603): 51 of 51.
- **By the author after the rebase:** `gate.test.ts` 25 of 25; `gate-readers`, `gate-table`, `source-rows-guard` and `check-plan` 399 of 399. The review before the rebase, with the reviewer's own trials, was on e00244b22.
- **Not run:** a real gate. The landing is the first one.
