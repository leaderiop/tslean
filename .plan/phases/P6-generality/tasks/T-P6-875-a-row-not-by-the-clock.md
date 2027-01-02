---
id: T-P6-875
title: "A test row that works in its own process is not red because the machine is busy"
phase: P6
lane: process
status: claimed
owner: obj-O6
claimed_at: 2027-01-02T11:31Z
size: M
priority: normal
depends_on: [T-P6-872]
human_gate: null
touches:
  - "vitest.config.ts"
  - "tests/vitest-projects.test.ts"
  - "tests/blocking-rows.test.ts"
  - "tests/blocking-rows-judge.test.ts"
  - "tests/support/**"
  - "packages/front/test/another-program.test.ts"
  - "packages/front/test/declared-twice.test.ts"
  - "packages/front/test/syntax-against-node.test.ts"
  - "packages/front/test/unlinked-names.test.ts"
  - "packages/cli/test/kept-library.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-875 — The limit of vitest finds no hang in work that blocks

> **Filed 2027-01-02 under PROTOCOL §16** (O3) by obj-O6, from step 3 of T-P6-872.

## Goal
A row whose work blocks the process of the test is red for the processor time it uses, or for standing still, and not for the time on the clock. A row that never ends is still found.

## Why
Vitest's limit is a timer of the process that runs the row. While a row blocks that process (the front end, a synchronous command), the timer cannot fire: vitest looks at the clock when the row has ended, and then turns a good answer red. So for such a row the limit finds no hang, and only judges how busy the machine was. The hooks had the same fault (T-P6-872).

**Counted in the kept red outputs** (`~/.cache/tslean/test-record/red-outputs`, 200 files, 2026-12-31 to 2027-01-02): 33 have a row over the limit of vitest, in 14 test files, and none of them has a failed expectation as well.

| File | Outputs |
|---|---|
| kept-library | 10, before its row was split in three; 600 s |
| another-program | 5 |
| run-check-known-failures, recorded-tsir-faults | 4 and 2, before T-P6-869 |
| syntax-against-node, drt | 2 each |
| eight others | 1 each |

**Where a row of another-program spends its time** ("an expression in each place, from place 0 on", 1,548 programs, load about 118 on 32 processors, two runs each):

| | Clock of the run | Processor time | Write | Front end | tsc | Two Nodes |
|---|---|---|---|---|---|---|
| plain | 55 s, 28 s | 11 s | 0.1 s, 1.2 s | 12.7 s, 5.6 s | 7.5 s, 2.7 s | 1.1 s |
| with the recorder | 127 s, 36 s | 15 s | 14.2 s, 1.6 s | 39.7 s, 5.8 s | 5.2 s, 1.8 s | 0.7 s |

The parts are seconds by the clock. Most of the work is the front end, in the process of the test. The processor time is the same each time; the rest is waiting for a processor and for the disk, and it changes up to five times from one run to the next.

## Instructions
1. Decide where the limit of such a row stands: processor time of its process and descendants, by the reader that exists (`processTime`). Somebody outside the blocked process has to look: it cannot look itself. `runAlone` already ends a file that takes too long (`limitMs`); say whether that is enough to find a hang, and after how long.
2. No higher number in place of a repair. A row that awaits keeps its limit by the clock: there the timer does fire.
3. The other hooks: T-P6-872 left about 350 hooks in about 325 test files that remove a folder by `rmSync` under the clock. None was red in the kept outputs but those repaired there. Move them to `removeAtEnd` in one mechanical commit, together with a change for which all test files run again anyway; and then a guard that no new one comes.

## Acceptance criteria
- [ ] A row: work that blocks and is slow because others run is not red
- [ ] A row: work that blocks and never ends is found, and the file is named
- [ ] No limit of the clock was raised
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The speed of the rows, and the recorder (T-P6-855).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-02T07:45Z · obj-O6 · note
- The runner's part is taken by a92d7a85af4dcdf1b into T-P6-855, which changes scripts/lib/test-record.mjs anyway: a folder that `runAlone` cannot remove is the red of that file, with its name, and the run goes on. Found in the review of T-P6-872. The other steps stay here.

### 2027-01-02T11:31Z · obj-O6 · claim
- By the coordinator's word, with the order of the instructions: first who looks from outside; no higher number; the about 350 hooks only with a change for which all test files run again anyway.
