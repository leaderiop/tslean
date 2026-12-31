---
id: T-P6-763
title: "A kept answer of Lean has the time of the machine: a record run dates it 1000 days ahead, so it is never dropped and no mark ends it, and the others are gone within hours"
phase: P6
lane: process
status: claimed
owner: obj-O7
claimed_at: 2026-12-31T03:54Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/support/lean-probe-cache.ts"
  - "packages/translate/test/support/lean-probe.ts"
  - "packages/translate/test/lean-probe-cache.test.ts"
  - ".reports/tsl/drt/mutation.json"
  - "packages/translate/test/concatenation-of-many-parts.test.ts"
  - "packages/translate/test/constant-long-text.test.ts"
  - "packages/translate/test/declaration-too-large.test.ts"
  - "packages/translate/test/expression-chain-depth.test.ts"
  - "packages/translate/test/external-lossy-arguments.test.ts"
  - "packages/translate/test/large-types.test.ts"
  - "packages/translate/test/literal-of-many-elements.test.ts"
  - "packages/translate/test/long-function-body.test.ts"
  - "packages/translate/test/value-printer.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-763 — A kept answer of Lean has the time of the machine

> **Filed under PROTOCOL §16** (O7). Found with landing place 2, which saw that the store is full and that its oldest file is two hours old.

## Goal
An answer of Lean that was paid for is there for the next gate, and an answer that no longer counts is never taken.

## Why
- A lone record run moves `Date` 1000 days ahead on purpose (`scripts/lib/test-record-clock.mjs`). The store of Lean's answers (`~/.cache/tslean/lean-probe`) is shared with such runs, and writes two times by `Date`.
- **The time of the last use.** It decides which answers go when there are more than 20,000. On 2026-12-31 about 04:50, 16,769 of 20,001 files had a time in 2029. They stay for good, and every other answer shares about 3,200 places: the oldest of these was from 02:07 of the same night. An answer that is gone is paid for again.
- **The time at which the run began.** A mark says that nothing counts that began before it (T-P6-589). 6,607 answers say that they began in 2029, so no mark ends them.
- `throw-free` took 2,490 s of processor time in one gate and about 500 s in another. This may be the reason; it is not shown.

## Scope
1. Both times come from a clock that a measurement does not move.
2. An answer that began after now does not count, and is written anew when Lean is asked. A file whose last use is after now is dropped first. So the store heals itself, and nobody deletes it by hand.
3. The other stores under `~/.cache/tslean` had no file with such a time on that day; nothing is changed there.

4. Added on 2026-12-31 by the coordinator: an answer in which Lean stops at a limit that it counts (heartbeats, depth of recursion) is used by the run that got it and is not kept, unless the test says that it expects one. One text of `throw-free` was answered four times and refused once, at 192,806 of 200,000 heartbeats, and the refusal was kept for everybody.

## Acceptance criteria
- [ ] A row: an answer that is kept, and one that is used, under the moved date has the time of the machine, for both times.
- [ ] A row: an answer with a beginning after now does not count, and the next run writes it anew.
- [ ] A row: when the store is full, files with a last use after now go before all others.
- [ ] A row: a mark ends an answer that was made under the moved date.
- [ ] Rows: an answer at a limit is not kept, and Lean is asked again; one that the test expects is kept, and answers no test that does not expect it; in a run that uses nothing kept it does not turn the store off.
- [ ] After some gates on it: the age of the oldest answer, in the log.
