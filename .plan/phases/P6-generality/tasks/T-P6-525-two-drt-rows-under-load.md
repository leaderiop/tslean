---
id: T-P6-525
title: "Two DRT rows about waiting processes are right on a loaded machine too"
phase: P6
lane: drt
status: done
owner: obj-O2
claimed_at: 2026-12-28T16:21Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/drt/test/endless-cases.test.ts"
  - "packages/drt/test/starved-worker.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-525 — Two DRT rows under load

> **Filed 2026-12-28T16:21Z under PROTOCOL §16** by obj-O2, on the coordinator's order, a slice of O3. Red in the full check of c7b8a4ebf.

## Goal
Both rows show what they showed, and a slow machine does not turn them red.

## Why
- `endless-cases`, "an oracle that cannot be asked before the case is asked for the case alone": the only row in which the start of the oracle counts for the case, since it dies when it is asked first. A case that uses 60 ms has a limit of 100, so 40 are left for the start.
- `starved-worker`, "a call the runner gave up …" (a worker per call): the patience of 400 ms is also the time that a stopped thread has to end. The row before leaves a parked thread of the same module. When it took longer, the call was not run at all, with another message.

## Instructions
1. `endless-cases`: the row with five times the time throughout, so that the case below the limit and the one above keep their distance in proportion and the start has five times the room.
2. `starved-worker`: before a run, wait for the end of what an earlier one left, with a time of its own, apart from the patience (`whenEnded`). The expected message stays the only one that is accepted.

## Acceptance criteria
- [x] Both files → exit 0, and the repaired rows with their neighbours ten times, beside other work (it asked for the whole files ten times, which is 90 s each)
- [x] The expectations of both rows are the same as before
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T16:27Z · obj-O2 · for review
- `endless-cases`: the row takes 300, 1000 and 300 ms at a limit of 500, where it took 60, 200 and 60 at 100. The verdicts asked for are the same. The start of the oracle has 200 ms of room instead of 40. The other rows are unchanged: there an oracle answers first, so its start does not count.
- `starved-worker`: before each row, `whenEnded` waits up to 60 s for the end of the threads that the rows before left at `m.ts`. The patience of the runs, 400 ms, and the message asked for are unchanged. No product code changed.
- Run: both files whole, 71 rows; the rows "cannot be asked before the case" and "the runner gave up" (5) ten times, under a load of about 80; `tsc` of `packages`: all green.
- That the start of the oracle and the thread left behind were the causes is read from the code and the log. The red rows were not reproduced.

### 2026-12-28T16:32Z · obj-O2 · after the review of a23725fad9c9aea9e
- **The cause in `endless-cases` is the size of the vitest process, not the load**, which the "Why" and the entry above do not say. The oracle starts as a copy of that process, and pays for giving the copy up before it is bash. The reviewer measured the processor time that bash had used at its first line, 40 starts each: 0 ms with a small parent, median 50 and at most 60 ms with one of 2,552 MB. In the check of c7b8a4ebf the vitest process had about 2,692 MB. 60 + 50 is above the limit of 100. The room of 200 ms holds for a process several times that size, so the numbers stay.
- The cause in `starved-worker` is shown by the log: the message "did not end within 400 ms after it was stopped", in the row after the one that leaves a parked thread.
- The wait before each row has a message of its own when a thread does not end. After the last row nobody waits, as before.
- **Does a user's `ts-lean drt` count the start?** Yes, for the first request of a process with the full limit, but it does not matter at the default: the limit is 5000 ms, a first timeout is tried again with six times that, and before a request with the short limit the oracle has to answer once, so its start is not counted there. Measured with the real `tsl-oracle`, 20 starts each, processor time at the first answer: median 50 ms, at most 310, from a process of 147 MB; median 140, at most 350, from one of 2,622 MB. Only `--timeout` near its least value of 100 comes near that. There the first try did time out in 2 and 8 of 20 starts.
- Only texts changed.

### 2026-12-28T16:33Z · a091-successor · review → done
- Verdict: APPROVED, code 01b69d349. It holds for a rebase with the same content.
- `endless-cases`: the verdicts asked for are the same. 300 ms is under the limit of 500 by 200, 1000 is over it by 500, and the third request goes to a new process as before.
- `starved-worker`: the key of the wait is the URL under which `tsrunner.ts` files its threads, so it waits for the right ones. A thread that never ends makes the next row red after 60 s, with a message of its own. One that ends late within that time passes; the product's message for it has its rows in `left-threads.test.ts`. After the last row nobody waits, as before.
- Repaired on request: that message, and the cause that the comment and the handoff named for `endless-cases`.
- Run by me: both files whole on 5bfee99ab, 71 of 71 in 138 s at a load of 50 to 75; the start of bash from a small and from a large process, in the entry above. After that only texts changed, and I ran nothing again.
- Not checked by me: the numbers for `ts-lean drt` with the real oracle are the author's. Open: `pnpm check`, deferred to the sentinel (PROTOCOL §9.2).
