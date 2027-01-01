---
id: T-P6-855
title: "The recorder stops a call once where its answer is sure, and writes nothing down of the run's own folder"
phase: P6
lane: process
status: in-progress
owner: obj-O3
claimed_at: 2027-01-01T19:27Z
size: M
priority: critical-path
depends_on: [T-P6-850]
human_gate: null
touches:
  - "scripts/lib/test-record-trace.c"
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/net.mjs"
  - "tests/test-record.test.ts"
  - "tests/test-reuse-modules.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-855 — The recorder stops a call once where its answer is sure, and writes nothing down of the run's own folder

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, by order of the coordinator.

## Goal

The recorder costs less for each call that names a file, and the list of what a test reads stays the same as today's, or gets longer.

## Why

The recorder stops a program twice at each such call. Measured on 2027-01-01, one run each, at a load of 75 to 136: an ordinary test file takes 1.4 to 5.9 s more of processor time with it, and there are about 35,500 recorded runs a day. tests/unlinked-names.test.ts in packages/front takes 601 s in place of 201, and 858 s by the clock in place of 206: it writes and reads nearly 2 million different paths, nearly all in its own temporary folder.

## Plan

1. **One stop where the answer is sure:** `stat`, `lstat`, `statx`, `access` and opening to read, when one look finds the path, no link is on it, and it may be read. Everything else keeps its two stops: what is not there, links, writing, creating, removing, renaming, listing, starting a program, and a program behind other mounts.
2. **Nothing is written down of the folder that the recorder itself made for the run**, which is fresh and empty at its start. A link out of it and a rename across its edge are written down as today.
3. **Another way to stop, the notification of the kernel (`seccomp` with `SECCOMP_USER_NOTIF_FLAG_CONTINUE`), is not taken, and needs no trial.** A call that is let go on that way never reports its end. The waiting rule below needs that end: without it, a run missed 34 to 138 of 3,000 files that a link was put over in the same moment. The gain would be small too: 4.6 in place of 5.9 µs a call.
4. What the recorder cannot follow leaves the run without a record, as today.
   **The waiting rule.** One look before the call is not enough, because another thread can change the name between the look and the call. So a call that removes, moves, exchanges or covers a name, or puts a link there, goes on only when every call with a sure answer is over; and while it is under way no answer is sure.
   - It cannot hang on a call that waits: a pipe, a device, a terminal and an open that begins at an open folder keep their two stops, and an interrupted call is made again by the kernel. If a call hangs in the kernel all the same, as on a disk that does not answer, the run goes on after 10 s and has no key.
   - A program outside the run is not held. Its move leaves its time on the file or the folder, and the run has no key then. That is as with two stops, but for a folder that was moved away and back and then got a new name in it.
5. All of it lands once, with a round that runs nearly everything again anyway, since the recorder is in the key of every record. Both landing places are told early.

## What it costs, and what the waiting costs

One run each on 2027-01-01, at a load of 62 to 170, in seconds of processor time of the whole run:

| Test file | No recorder | Today's | New | New, second run |
|---|---|---|---|---|
| changed-built-in-table | 44.5 | 53.0 | 50.8 | 49.4 |
| unlinked-names | 208.9 | 556.2 | 398.7 | 438.7 |
| step-record | 32.0 | 37.1 | 36.1 | 34.6 |

The second run had the counter of the waits in it:

| Test file | Removes and moves | Waited | All waits together | The longest |
|---|---|---|---|---|
| changed-built-in-table | 12,821 | 153 | 0.007 s | 0.9 ms |
| unlinked-names | 433,744 | 117 | 0.080 s | 6.6 ms |
| step-record | 6,951 | 71 | 0.002 s | 0.1 ms |

## Acceptance

- [ ] Inside one run each record of today is compared with the new one: the eleven files of the study, then the whole front, translate and cli suites once. Any difference stops this task
- [ ] The code says why a file that vanishes between the look and the call cannot make a record lie
- [ ] A row: a file that a program outside the run puts into its folder is noticed, or the code says why it cannot be an input
- [ ] A row: each kind of call that the recorder cannot follow leaves the run without a record
- [ ] Rows: a name is moved, exchanged, replaced, or its folder is, or the open or the current folder is, while another thread opens it; each rule is taken out once, and its rows are red
- [ ] A row: an open that waits, for a pipe or a lease, does not hold up a thread that moves a file
- [x] What the waiting costs, measured on two files that remove much
- [ ] As many test files of the three suites get a key as with today's recorder, or each difference is explained
- [ ] The count of a day, clock and processor apart, with the price of the one full run beside it


## Handoff log
