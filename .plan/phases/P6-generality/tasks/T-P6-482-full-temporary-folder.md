---
id: T-P6-482
title: "A full temporary folder looks like a red test"
phase: P6
lane: process
status: review
owner: obj-O3-375
claimed_at: 2026-12-28T08:00Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/heavy.mjs"
  - "scripts/gate.mjs"
  - "scripts/lib/temporary-room.mjs"
  - "tests/temporary-room.test.ts"
  - "tests/support/gate-world.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-482 — No check starts when the temporary folder is full

> **Filed 2026-12-28T07:59Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order, a slice of O3.

## Goal
A check does not start when the temporary folder has too little room, and says so.

## Why
On 2026-12-28 about 08:58 no command could write to `/tmp`: it had no free file entries (1,048,576), with 32 GB still free. A run at that moment ends with "No space left on device" somewhere in its output, which looks like a red test.

## Instructions
1. `scripts/heavy.mjs` and the start of `scripts/gate.mjs` read the free entries AND the free space (`statfs`) of the folder that the run will use for temporary files, and of the system's own `/tmp` when that is another file system: programs write there whatever `TMPDIR` says.
2. Below 5 % of either, nothing starts: a message with the folder, which of the two is short and how much is left, and an exit code that no reader takes for a red test.
3. A file system that has no fixed number of entries gives 0 for it (btrfs): that is no lack.
4. Nothing is deleted.

## Acceptance criteria
- [x] Rows: short of entries, short of space, enough of both, no fixed number of entries, a second file system
- [x] `heavy.mjs` and `gate.mjs` start nothing in the first two, and the exit code is not that of a red test
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T08:11Z · obj-O3-375 · claimed → review
- **Did:** `scripts/lib/temporary-room.mjs` reads the free file entries and the free space of the run's `TMPDIR` and of `/tmp`. `heavy.mjs` asks it before it waits and again when it has its place, and ends with 5, the code that `run-check.mjs` already has for this. The gate asks it before the first check and refuses (3).
- **A folder that fills up during a gate:** a check that ends with 5 has NO RESULT, nothing is kept of it, and the gate refuses, unless another check is really red. `gate-together.mjs` blames no branch for it: it takes only 1 for red.
- **Deviation:** 5 % of the space, but never more than 5 GiB. 5 % of `/home` here are 95 GiB, and `run-check.mjs` asks for 5 GiB as well. `TSL_MIN_FREE_GB` sets another amount, as there. The entries have no such limit.
- **Not seen:** a folder that fills up while a test runs and whose test ends red by itself. That needs the output of each test.
- **Not built:** `run-check.mjs` alone still looks at the space only. Under `heavy.mjs` and the gate the entries are looked at.
- **Tests:** `temporary-room` 11; `heavy-queue`, `gate`, `heavy-guards`, `gate-together`, `gate-together-made`, `test-reuse-commands`, `suite-record` and the files about the test tree green. No hand mutants.
