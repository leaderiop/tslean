---
id: T-P6-482
title: "A full temporary folder looks like a red test"
phase: P6
lane: process
status: done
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
- [x] Rows: short of entries, short of space, enough of both, no fixed number of entries, a second file system
- [x] `heavy.mjs` and `gate.mjs` start nothing in the first two, and the exit code is not that of a red test
- [x] Rows with made-up groups for instruction 5, and one try on the real machine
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

### 2026-12-28T08:29Z · obj-O3-375 · the three findings of the review by a1633c41cdf09db76, repaired
- **A check outside `heavy.mjs`:** the gate asks for room before each command, and again after one that did not end with 0. If something is short, there is NO RESULT and nothing is kept, so `gate-together.mjs` puts no branch out. Still not seen: a folder that was full while a test ran and has room again when it ends.
- **The wait for the stress part:** it ends at once when the process has ended without a record, and in any case after 120 s (`TSL_GATE_STRESS_START_MS`), when the gate stops the part it started. Both refuse (3) as "no result" with the reason.
- **When it cannot be told** (a `TSL_MIN_FREE_GB` that is no number, a folder that may not be entered): `noRoom` says so instead of throwing; `heavy.mjs` ends with 5 and the gate refuses.
- **Tests:** `temporary-room` 16. On the gate before, the rows for a folder that fills up, for several branches and for a stress part that never begins are red. The row for a stress part that ends at once accepts both orders, because the gate can also see it running first. With `gate`, `gate-together`, `gate-together-made`, `heavy-guards`, `heavy-queue` and `stress-lane`: 348 green.

### 2026-12-28T08:32Z · obj-O3-rev-409 · review → done
- **review: approved**, the code at d540cae08, after three repairs: a check outside `heavy.mjs` was red in a full folder, the gate could wait for good for a stress part that had ended without a record, and `heavy.mjs` ended with 1 when it could not ask.
- **Does it stop a healthy run?** No case found. Tried on the first head: btrfs with 0 of 0 entries, a TMPDIR that is not there, one that is a file, `/proc`, `/dev/shm`, `/run/user`: the run starts. On a real small tmpfs it ends with 5 for a full TMPDIR, and for a full `/tmp` alone.
- **Run by the reviewer on this head:** `temporary-room` 16 of 16. Three mutants, all killed: no look after a failure, no look before a command, no limit for the stress part. I did not run the other six files.
- **Outside the repository:** the script of the sentinel took exit 5 for a red main; the coordinator changes it.

### 2026-12-28T09:11Z · obj-O3-375 · done → review, for instruction 5 only
- **Did:** `readLowWeight` reads weight and use of the groups beside the scope of the run, `yieldedShare` says what a run gets from them, and the guard starts a run at idle + that ≥ 25 %. For every run of the queue, `--train` or not.
- **Not all of their use counts:** under full load they keep the share of their weights beside the 100 of the run. Five busy scopes of 20 keep half of the processor; one of 5 keeps a twentieth.
- **What counts as busy, as before:** a higher weight (30 too), other users, a group that is not in both readings, a kernel that does not tell niced time apart (it would count twice), a run that gets no scope.
- **On the real machine:** the scopes of `heavy.mjs` have the weight 100 and are in `app.slice`, beside those of the agents. At 10:06 `--status` said 8.5 % idle and 18.2 % that gives way. Four busy loops of weight 5 (12.5 % of the machine) gave 9.7 % over 20 s with 38 % idle. On one shared core a scope of 100 did 167 rounds while one of 5 did 9.
- **Tests:** heavy-guards 4 new rows, heavy-queue 1; heavy-guards, heavy-queue, memory-scope, temporary-room, gate-readers and blocking-calls-guard green. No hand mutants.
- **Repaired after the first look of obj-O3-rev-409:** what quiet groups leave over goes to the busy low ones too, not only to the run; the first formula could be 5.2 points too generous. Now the groups are served one after the other, the quietest for its weight first; one more row.

### 2026-12-28T09:16Z · obj-O3-rev-409 · review → done, instruction 5 and the text of PROTOCOL §14
- **review: approved**, the code at 11d5413fc and the text at a4edbe852.
- **The formula.** The first one gave the run what quiet groups leave over, though the busy ones of low weight get their part of it: 26.6 % for an exact 20.0 % with five busy and five quiet groups. Over 200,000 random mixes it was up to 5.2 points too high. The one pass that replaces it agreed with the exact split by weights to 2e-16 over 100,000 mixes; that was run on the reviewer's draft of it, and the committed code was read against that draft.
- **Read, and right:** niced time is not counted twice; a group that begins, ends or crosses the bound of 20 within the window counts as busy; without a scope nothing counts.
- **PROTOCOL §14:** a claim goes by the idle share alone, by the coordinator's decision; the queue counts what gives way as well.
- **Not run by the reviewer:** the test files. The author reports `heavy-guards` 59, `check-plan` with `gates-on-the-repository` 274, and the files of the gate's guards and source-readers 653, all green.
