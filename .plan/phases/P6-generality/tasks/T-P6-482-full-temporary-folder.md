---
id: T-P6-482
title: "A full temporary folder looks like a red test"
phase: P6
lane: process
status: claimed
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
  - "scripts/lib/check-slots.mjs"
  - "scripts/lib/memory-scope.mjs"
  - "scripts/check-steps/README.md"
  - ".plan/PROTOCOL.md"
  - "tests/heavy-guards.test.ts"
  - "tests/heavy-queue.test.ts"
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
5. (Added on 2026-12-28 at 10:04 on the coordinator's order: the guard of the same queue.) What scopes of low weight use counts as free for the start of a run, because they give way: a `CPUWeight` of at most a fifth of the run's own, beside the scope of the run. The guard of the memory stays as it is. `heavy.mjs --status` prints both numbers.

## Acceptance criteria
- [ ] Rows: short of entries, short of space, enough of both, no fixed number of entries, a second file system
- [ ] `heavy.mjs` and `gate.mjs` start nothing in the first two, and the exit code is not that of a red test
- [ ] Rows with made-up groups for instruction 5, and one try on the real machine
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
