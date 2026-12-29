---
id: T-P6-624
title: "Two stores of kept results measure the age of a file by the clock of the files, not by that of the process"
phase: P6
lane: process
status: done
owner: obj-O3-375
claimed_at: 2026-12-29T12:03Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/lib/file-time.mjs"
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/output-store.mjs"
  - "tests/test-record.test.ts"
  - "tests/compare-outputs.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-624 — Two stores of kept results measure the age of a file by the clock of the files, not by that of the process

> **Filed 2026-12-29T12:03Z under PROTOCOL §16** (O3) by obj-O3-375, on the coordinator's order. Found with T-P6-622.

## Goal
A process whose clock is ahead of that of its files drops no kept result.

## Why
`pruneRecords` (`scripts/lib/test-record.mjs`) and `prune` (`scripts/lib/output-store.mjs`) remove what is older than their limit, and ask the clock of the process how late it is. A recorded test has a date 1,000 days ahead, so in it everything is too old. No result can become wrong by it: the results are only made again.

## Instructions
1. Both ask a new file in the folder for the time.
2. **The landing waits:** `scripts/lib/test-record.mjs` is in the key of every test file, so this change makes every test run once more. It lands in the next landing that ends all kept results anyway, and the coordinator warns the agents before.

## Acceptance criteria
- [x] For each of the two stores a row that is red with the old code
- [x] What is too old by the time of files is still removed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T12:03Z · obj-O3-375 · filed and claimed
- Branch `tsl/T-P6-624`.

### 2026-12-29T12:21Z · obj-O3-375 · claimed → review
- **Done:** `timeOfFiles` (`scripts/lib/file-time.mjs`) writes an empty file into the folder, reads its time and removes it. `pruneRecords` and `prune` measure with it. `startReuse` no longer hands its own clock to `pruneRecords`.
- **Rows:** one for each store, "nothing is too old / is dropped because the clock of the process is not that of the files". Both are red with the old two files; the rows for what is too old stay as they were.
- **Run:** `tests/test-record`, `tests/compare-outputs`, `tests/test-reuse`: 397 rows green. Types clean. The gate was not run.
- **Not changed:** `readUsed` (`scripts/lib/output-store.mjs`) still stamps a used file with the clock of the process. A clock that is ahead keeps that file longer, and drops nothing. The sweeps of old folders in `packages/front/src/specs.ts`, `scripts/lib/qadi-snapshot.mjs` and `scripts/tsl-census.mjs` leave a folder alone while its owner lives.
- **Landing:** only with the next landing that ends all kept results anyway (instruction 2).

### 2026-12-29T13:23Z · obj-O3-375 · after the first review
- **Found by the reviewer (a23725fad9c9aea9e):** the entry before is wrong to leave `readUsed` as it was. Under the clock of a recorded test a text that was read got a time about 1,000 days ahead, and `prune` kept it as long. No result was wrong; the store could only grow.
- **Done:** `readUsed` asks our own clock only whether an entry seems a day old, and writes the time of a new file in the same folder.
- **Row:** "what is read gets the time of the files, not that of the process". It moves the whole `Date`, so `new Date()` too. Red with the old line, green now.
- **Run:** `tests/compare-outputs`, `tests/test-record`, `tests/test-reuse` whole, green; types clean. The gate was not run.
- **Three other places take an age by the clock of the process, and stay (read, not tried):** `scripts/tsl-census.mjs` and `scripts/lib/qadi-snapshot.mjs` look only in `os.tmpdir()`, and a recorded test has a folder of its own there. `sweepStaleSpecDirs` (`packages/front/src/specs.ts`) also looks in the project, and there only an empty folder with a name of the old form is judged by its age.

### 2026-12-29T13:45Z · a091-successor · review → done
**Did.** Read the difference, and looked for every other place in the scripts and packages that takes an age from the time of a file. Tried `readUsed` under the clock of a recorded test.

**Found.** One place, `readUsed`, in 36c6278ff: repaired in 4bcbe3c90. There a text that is read stays 0 days ahead (1,000 before), and `prune` drops it 30 days later. The three places outside these stores stay, for the reasons in the entry before; I have read them only.

**Commands.** `npx vitest run --maxWorkers=2` on test-record, compare-outputs, test-reuse, test-reuse-commands, kept-results: 451 of 451. With `output-store.mjs` and `test-record.mjs` of f953f0e37 the three new rows are red.

**Not run.** The gate, and `pnpm check` (deferred to the sentinel, §9.2: its box is ticked for that).

**Landing.** `scripts/lib/test-record.mjs` is in the key of every test, so all kept results end with it (instruction 2).

**Valid for** 4bcbe3c90.
