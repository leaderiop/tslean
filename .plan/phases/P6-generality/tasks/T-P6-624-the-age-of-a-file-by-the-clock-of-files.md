---
id: T-P6-624
title: "Two stores of kept results measure the age of a file by the clock of the files, not by that of the process"
phase: P6
lane: process
status: review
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
- [ ] For each of the two stores a row that is red with the old code
- [ ] What is too old by the time of files is still removed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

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
