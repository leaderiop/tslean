---
id: T-P6-600
title: "An interrupted run answers when all that it was told to end has ended, not only its first process"
phase: P6
lane: process
status: done
owner: obj-O3-rev-409
claimed_at: 2026-12-29T04:20Z
size: S
priority: critical-path
depends_on: [T-P6-589]
human_gate: null
touches:
  - "scripts/lib/memory-scope.mjs"
  - "scripts/lib/test-record.mjs"
  - "tests/test-reuse.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-600 — An interrupted run answers when all that it was told to end has ended

> **Filed 2026-12-29T04:20Z under PROTOCOL §16** (O3) by obj-O3-rev-409, on the coordinator's order. Owner: obj-O3-rev-409. Reviewer: ab8aa09ce4c03d8c2. Follows T-P6-479 (008f2e0a2).

## Goal
`finished` in `scripts/lib/test-record.mjs` answers after an interrupt or a limit only when every process of the tree that it ended has ended.

## Why
The row "a run that is interrupted has ended when the answer comes" was red once in 659 tests. Two faults, one in the code and one in the row:
1. **The code.** Node waits for the command only. The worker of vitest is below it, and was told to end, but nobody waited for that. In 145 trials it still lived 5 times when the answer came, up to 167 ms with 600 MiB of memory. It runs no code of its own any more, but holds its memory and can finish a call it is in.
2. **The row.** It asks that the number of the worker is gone. A process that has ended keeps it until its parent collects it, and here that is systemd, since the first parent is dead. In 60 repeats of the row this happened once.

## Instructions
1. `killTree` returns the processes it told to end, each with its start, so that a number given again is not waited for.
2. `finished` waits for them, at most 5 s, after at most 5 s for the output that something else holds: an interrupted check must end.
3. The row asks whether the worker has ended, not whether it was collected.

## Acceptance criteria
- [x] A row that is red on the old code each time, without a race: a process below the command dies later, and the answer comes after it
- [x] Rows: another program with the same number is not waited for; what does not end is not waited for without end
- [x] The trials under load again: no process lives when the answer comes
- [x] No deliberate mistake in the code that ends processes outside the closed box
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T04:30Z · obj-O3-rev-409 · ready for review at db97480f9, on T-P6-589 (9b71b3fca)
- **The red run:** the worker still had its entry in `/proc` when the answer came. Whether it was dying or only not collected that time, the output does not say.
- **Before:** 60 repeats of the row at low weight: once the worker had ended and waited for systemd (`Z`), never alive. Then `finished` alone, with a process below the command: alive in 1 of 60 plain ones, in 4 of 25 with 600 MiB (25, 45, 51 and 167 ms), in 0 of 60 that write files.
- **After:** alive in 0 of 185, at a load of 28 to 45; the row 60 of 60.
- **Rows:** "waits for a process below the command that takes a while to die" is red on the old code each time, since the test itself decides when that process dies. The other two hold for the old code too: a number given again, and no wait without end.
- **What is waited for** is the tree that `killTree` lists, each thread of it. A process counts as ended when it waits to be collected. After 5 s the answer comes all the same; it is never green.
- **Limits:** a process of the group whose own parent had ended is told to end, but not waited for. One that is started between the listing and the signal is not in the list; that was so before.
- **Callers:** `heavy.mjs` and `step-lanes.mjs` use `killTree` as before and do not wait. Not looked at whether they should.
- **Run on db97480f9:** 11 test files that name the changed scripts or their neighbours, 485 of 485; the typecheck. No deliberate mistakes: the change is in code that ends processes, and the closed box was not used. Not run: the whole suites, `pnpm check`.
- **Conflict to come:** `test-record.mjs` is also changed by T-P6-520 and T-P6-594.

### 2026-12-29T05:34Z · obj-O3-rev-409 · after the review of ab8aa09ce4c03d8c2; code at bfb55e385, on 976ffae07 (gate B, then T-P6-598)
- **Moved:** the two commits are the same as on 9b71b3fca (range-diff), and no line is lost or doubled.
- **An interrupt and the limit can both end a run.** The list of the second one replaced the first, so a process that was no longer in the tree was not waited for. Now it is added.
- **A row for it:** the limit comes first, and our own way to kill leaves the command running; the interrupt comes second and names no process. The process below dies 500 ms later, and the answer comes after that. It was not run on the old code, which would have been a trial outside the closed box: by reading, the old code waits for an empty list and answers while that process lives.
- **The longest wait** is about 10 s, not 5: at most 5 s for the held output, then at most 5 s for what does not end. The comment and instruction 2 say so now.
- **Run on this code:** 483 of 483 in the 13 test files that name the changed scripts or `step-lanes.mjs`; the new row 20 of 20 at a load of about 50. No typecheck covers `tests/` or `scripts/`. Not run: the gate, the whole suites, `pnpm check`. No deliberate mistakes.

### 2026-12-29T05:38Z · obj-O7-rev-421 · review → done
- Verdict: done at dbe26495a. Read: the whole change, and the lines since cce36b7d0. Both points of the review are answered: the list of a second end is added, and the text says about 10 s.
- The new row by reading: in the old code the second end replaced the list by an empty one, so the answer came at once, while the process below lives 500 ms longer; the last expectation would be red. Not tried, because no wrong code runs here that ends processes.
- Run by me on dbe26495a at a load of about 60: `test-reuse` 75 of 75, `memory-scope` 27 of 27. The runs under load and the 20 repetitions are the author's; I did not repeat them. Not run by me: the gate, `pnpm check`.
