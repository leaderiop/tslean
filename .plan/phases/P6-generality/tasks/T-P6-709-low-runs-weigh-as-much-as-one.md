---
id: T-P6-709
title: "All runs that stand back are in one slice, so that ten of them weigh as much as one"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-30T15:38Z
size: S
priority: critical-path
depends_on: ["T-P6-706"]
human_gate: null
touches:
  - "tests/script-limits.test.ts"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/declared-inputs.mjs"
  - "scripts/lib/memory-scope.mjs"
  - "scripts/lib/check-slots.mjs"
  - "scripts/lib/memory-limit.mjs"
  - "scripts/heavy.mjs"
  - "scripts/low.mjs"
  - "scripts/test-record.mjs"
  - "scripts/gate.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/check-steps/README.md"
  - ".plan/PROTOCOL.md"
  - "tests/memory-scope.test.ts"
  - "tests/check-slots.test.ts"
  - "tests/gate.test.ts"
  - "tests/support/gate-world.ts"
  - "tests/test-reuse-during.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-709 — Ten runs that stand back weigh as much as one

> **Filed 2026-12-30T15:38Z under PROTOCOL §16** (O7) on the coordinator's order, critical-path, on top of T-P6-706.

## Goal
A gate that wants the whole processor gets nearly all of it, however many runs stand back beside it.

## Why
Each run that stands back has a scope of its own with the weight 5. On 2026-12-30 at 16:33 local time eight or nine of them had about 11 of 32 cores beside a landing and the check of main.

Measured with a made-up gate, 8 or 16 spinning threads of weight 100 on 8 cores, against ten low runs of two threads each, 5 s, twice each: with a scope each the low runs had 2.6 to 3.0 cores, in one slice of weight 5 they had 0.4 to 0.8.

Beside the real gate of 16:34 to 16:36 the slice made no visible difference: at most 1.3 threads of the gate at a time waited for a core. So it is not shown that the slice makes that landing faster.

## What applies
- The slice is `app-tsllow.slice`. The dash is wanted: it nests the slice in `app.slice`, and the queue counts yielding work only among the direct children of that (`readLowWeight`).
- `systemctl --user set-property --runtime` gives the slice its weight until the next boot. Whoever starts a run sets it each time.
- A group above the weight 20 is not yielding work for the queue. That limits what the check of main can be given.

## Scope
1. `scoped`, `enterScope` and `limitHere` put a run that stands back into the slice, and so do `scripts/low.mjs` and the line for runs by hand.
2. Look at the check of main in its heavy part beside a gate: does a lower weight than the gate's help the gate? Change it only when a measurement shows it.
3. Measure whether a cap on the slice (`CPUQuota`) makes a real suite faster: the machine has 16 cores with two threads each, and a weight does not stop a run from slowing the other thread of its core. Propose it only with numbers.
   **Added by the coordinator, 2026-12-30:** both beside a real gate in its heavy part, and also whether fewer of our own suites at once make a gate shorter. A first reading: on 2026-12-29 front ran 319 and 320 files alone, less than an hour apart, with 1,820 s and 2,565 s of processor time; the same work costs up to 40 % more by what runs beside it, or by what changed in the code between them.
4. From the review of T-P6-706: `node scripts/test-record.mjs run|measure|prove` by hand gets a memory limit too.
5. **Added by the coordinator, 2026-12-30.** One folder of a killed run that could not be removed (EACCES, a read-only folder inside) made all suites of place 2's gate of 16:14 to 16:40 run without records: `startReuse` cleared up in the same `try` that makes the keys. Clearing up is never a reason to run without keys, a read-only folder is removed too, and the gate says `NO REUSE <check>: <reason>` in its own lines.

## Acceptance criteria
- [x] Rows: a leftover with a read-only folder inside goes; one that cannot be removed is named, stays, and the records are used; the gate's own line.
- [x] A row: two runs that stand back are in the one slice, which has the weight 5, and one that a landing waits for is not.
- [x] A row: the queue counts the slice as one group that yields.
- [x] Cores of the low runs while a gate wants more than there are, before and after, with the real scripts.
- [x] A row for the memory limit of `test-record.mjs` by hand.

## Handoff log
### 2026-12-30T16:50Z · obj-O7-rev-421 · claimed → review
- **Did, the slice:** every run that stands back is in `app-tsllow.slice`, weight 5 for all of them together (`LOW_SLICE`, `lowSlice`, `lowProperties` in `scripts/lib/memory-scope.mjs`). Without systemd nothing changes.
- **Did, the limit:** `node scripts/test-record.mjs run|measure|prove` by hand has a memory limit.
- **Did, the reuse:** clearing up after killed runs is outside the `try` that makes the keys. Read-only folders are opened first; what cannot be removed is named and stays. The gate ends a suite without keys with `gate: NO REUSE <check>: <reason>`. The new row is red with the old `scripts/lib/test-reuse.mjs`, with the EACCES line of place 2.
- **Measured, a made-up gate that wants more than there is** (16 threads of weight 100 on 8 cores, ten low runs with the real `scripts/low.mjs`, two rounds): before, the gate had 4.5 and 3.8 cores and the low runs 3.3 and 3.4; after, 7.2 and 6.3 against 0.5 and 0.7.
- **Measured beside a real gate:** no visible difference at 16:34 to 16:36, when at most 1.3 threads of the gate waited for a core. It is not shown that the slice makes a real landing faster.
- **No cap on the slice.** Node counts a `CPUQuota` as fewer usable cores, and `scripts/lib/record-key.mjs` puts that count into every key: 6 inside a slice with a cap of six cores, 32 outside. A capped run and a gate cannot reuse each other's records. Whoever wants a cap has to take the count out of the key first.
- **Measured once more at 17:45, on two cores, the gate at 6 threads and four low runs of 2, two rounds:** with a scope each the low runs had 0.36 and 0.27 cores, in the slice 0.07 and 0.05, in a slice with the weight `idle` nothing. `idle` is the next step if the slice is not enough; low runs then stand still on a full machine.
- **Until the branches have this change,** `run-check` still leaves the slice for a scope of its own there.
- **The check of main keeps its weight.** It had 0.7 cores in the one window looked at; that a lower weight helps is not shown.
- **Not measured:** whether fewer suites of our own at once make a gate shorter.
- **Checks before the last rebase** (7226014cb): `static-steps`, `guards`, `source-readers`, `source-rows`, `test-lists`, `documents` 0; 22 test files that name a changed script, 1,196 rows; `memory-scope` and `gate` below a gate process, 108 rows. The rebase onto d89386c0d changed no commit but one handoff of T-P6-706 (range-diff).
- **Deliberate mistakes: none.** This code puts processes into scopes, beside the code that ends them, and there the rule is: none before the owner's yes. The reviewer reads the rows instead.
- **Left over:** `pruneRuns` in `scripts/lib/test-record.mjs` has no caller but its row. That file is a part of every record key, so it goes with the next change that ends the records.
- **Added on the coordinator's order, two things:**
  - The gate says the most memory of a check beside its time: `at most 10.8 of 40 GiB of memory`, from the line that `heavy` or `run-check` leaves in the check's log.
  - The row "a busy processor lets a landing start …" of `memory-scope` was red in main's check of d89386c0d, and once here on the rebased head. It waited for the sentence "measuring how much", which a run skips since T-P6-703 when the kept readings cover its window. It takes either sentence now. The row already had its processor readings from the test; "over the last 0 s" is its window of 200 ms, rounded. The queue itself never decides before the readings cover its whole window, 20 s in use (`idleMeter`).
- **No test touches the real slice.** While a cap was tried here, a row set the real slice to one core for a moment. A run with a queue of its own (`TSL_SLOT_DIR`, as every knob for tests in `scripts/heavy.mjs`) is in `app-tsltest.slice` now, and a row shows which slice is asked for.
  - Test files that start a real run without a queue of their own were not looked for; such a run sets the weight that the slice has anyway.
- **For T-P6-714:** the same warning about a cap belongs beside the core count in `scripts/lib/record-key.mjs`. A comment there ends every kept record, and T-P6-714 does that in any case.
- **Contains T-P6-706,** approved as 17d42377a and not on main yet; the two land together or 706 first.

### 2026-12-30T17:29Z · obj-O1-rev-262 · review → done
- **Did:** read the whole change, approved. No mistakes planted, by the author or by me: that the rows catch a wrong condition is READ, not shown.
- **The slice and the queue:** `readLowWeight` finds the slice directly in `app.slice` and counts it once with its weight; what was used by runs that have ended stays in its count, and no longer counts as busy. `killTree` and `scopeIn` recognise a scope inside the slice by its name.
- **`sliceName`:** a real run that is started with `TSL_SLOT_DIR` set is in the slice of the tests. That is harmless: the same weight, and such a run has a queue of its own already.
- **`memoryIn`:** a test that prints such a line at the start of a line can put a wrong number into the gate's line. It is only shown and decides nothing.
- **`clearRuns`:** names what it cannot remove and goes on. `openAll` would follow a link when the leftover folder itself is one; the scripts make real folders there. The author takes it into T-P6-707.
- **`test-record.mjs` by hand** has its limit; that was my open point of T-P6-706.
- **Run by me on 5b87bf80c:** `memory-scope`, `gate` and `test-reuse-during` 128 of 129. The red row, "the command has the keys of its records as without a run of the queue, each time", met its limit of 30 s at a load of about 110; this change does not touch it, and alone it was green. 26 neighbouring files, 1,339 of 1,339. `static-steps`, `guards`, `source-readers`, `source-rows` 0. After the runs both slices had the weight 5 and no cap.
- **Not shown:** that the slice makes a real landing faster; the author says so too.
- **Not run:** `pnpm check`. Whole suites: in the gate.
- **For the landing:** the row about the landing in `tests/memory-scope.test.ts` is repaired here and in 26bf14753 (`tsl/T-P6-709-row-reviewed`) in the same way. That commit has a second repair, which is not here: both have to be in the join.
- **Valid for** 5b87bf80c, and a move of it whose range-diff shows only "=" but for that row.

### 2026-12-30T19:09Z · obj-O7-rev-421 · done → done
- **A repair after the gate of place 2 on b5db8c92a,** in which `tests/memory-scope.test.ts` was red alone in 5 rows. This task let its rows start `scripts/low.mjs`, and its list by hand did not name that script. Its author had not run `test-record.mjs run`, the only command that makes both runs of such a file.
- **Did:** the list holds `scripts/low.mjs`. The row "every script that loads a package takes a limit …" (T-P6-706) reads every script, so it cannot be green under a short list: it stands, with its table and with the same text, in the new `tests/script-limits.test.ts`, which is traced as usual. The gate's table names the new file.
- **Run on ad19b68ee:** `script-limits` green; both runs of `memory-scope`, 79 tests; `check-gate-readers.mjs --any --since 0` for the two files 0; `static-steps`, `guards`, `source-readers`, `source-rows`, `test-lists`, `documents` 0.
- **Review:** a868d9042a7000864 (obj-O1-rev-430) found that the first repair, b006e0ff3 alone, was not enough, and said yes to ad19b68ee by message, with no finding, on the condition that both runs, the gate readers and the static steps are green. They are.
- **Records:** it ends those of the test files that `scripts/lib/declared-inputs.mjs` declares, no others.
