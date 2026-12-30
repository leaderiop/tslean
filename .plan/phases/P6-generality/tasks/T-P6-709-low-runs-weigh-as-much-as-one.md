---
id: T-P6-709
title: "All runs that stand back are in one slice, so that ten of them weigh as much as one"
phase: P6
lane: process
status: in-progress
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
- [ ] Rows: a leftover with a read-only folder inside goes; one that cannot be removed is named, stays, and the records are used; the gate's own line.
- [ ] A row: two runs that stand back are in the one slice, which has the weight 5, and one that a landing waits for is not.
- [ ] A row: the queue counts the slice as one group that yields.
- [ ] Cores of the low runs while a gate wants more than there are, before and after, with the real scripts.
- [ ] A row for the memory limit of `test-record.mjs` by hand.
