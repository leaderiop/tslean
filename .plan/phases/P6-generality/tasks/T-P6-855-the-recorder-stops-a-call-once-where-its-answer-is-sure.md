---
id: T-P6-855
title: "The recorder stops a call once where its answer is sure, and writes nothing down of the run's own folder"
phase: P6
lane: process
status: review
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
  - "scripts/lib/leftovers.mjs"
  - "scripts/test-record.mjs"
  - "tests/test-record.test.ts"
  - "tests/leftovers.test.ts"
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

- [x] Inside one run each record of today is compared with the new one: the eleven files of the study, then the whole front, translate and cli suites once. Any difference stops this task
- [x] The code says why a file that vanishes between the look and the call cannot make a record lie
- [x] A row: a file that a program outside the run puts into its folder is noticed, or the code says why it cannot be an input
- [x] A row: each kind of call that the recorder cannot follow leaves the run without a record
- [x] Rows: a name is moved, exchanged, replaced, or its folder is, or the open or the current folder is, while another thread opens it; each rule is taken out once, and its rows are red
- [x] A row: an open that waits, for a pipe or a lease, does not hold up a thread that moves a file
- [x] What the waiting costs, measured on two files that remove much
- [x] As many test files of the three suites get a key as with today's recorder, or each difference is explained
- [ ] The count of a day, clock and processor apart, with the price of the one full run beside it


## Handoff log

### 2027-01-02T03:42Z · a091-successor-2 (obj-O3) · in-progress → review (code 0e89880d8, branch `tsl/O3-join`, on main e058fc58c)
- **Three commits, each with a revert of its own:** b425e9652 (this task), d2fca35b9 (T-P6-864), 0e89880d8 (this task, second part).
- **Second part, new since the plan.** Since T-P6-816 the wall starts through `nsenter`, which joins the users and the processes of another program. The recorder took each `setns` for another view of the files, so 36 test files had no key and ran in every check. Now a call is no reason when it names kinds, and only these two. One that names the mounts, or names no kind, stays one. Nine rows.
- **Acceptance:**
  - The records, compared inside one run: the eleven files of the study, the same; the 1,016 test files of front, translate and cli, 1,016 the same and none different; the 36 files with the second part, 36 the same. A log that misses a file was not seen.
  - Keys over the same 1,016 files: 984 with today's recorder, 987 with the new one, none lost. The three more are another-program, changed-built-in-table and syntax-against-node, which were red alone in today's run and so have no record of it. That count is of the first two commits. With the second part all of the 36 files have a key.
  - A file that is only read behind the wall: it is in the list, and a change of it changes the key. Tried with one test that is not in the repository.
  - Each rule was taken out once. Without the waiting 41 to 64 files were missing in four rows; without "nothing is sure while something changes" 302 to 322 in three; without the two stops of an open that begins at an open folder 230 and 264 of 1,000. In the second part four rows are red with the old recorder, two when mounts are let through, and two when a call that says no kind is.
  - Mounts, and another root, have no row of such a race.
- **Green on 0e89880d8:** the nine quick checks; test-record, test-reuse-modules and declared-inputs, 354 passed, 1 skipped.
- **Review** by a4acaf9379d5cf3d7: yes, with two conditions, the 36 files and the count of keys. Both are met.
- **It saves processor time, and clock where a file runs alone.** By calculation: 15,000 to 35,000 s of processor time a day for the first part. For the second, 322 runs of the 36 files took 60,997 s since 1 January 17:00; 65 of them, 14,007 s in 9.5 hours, would have been answered from a record. The count of a day after the landing says what it is.
- **What it costs once:** the recorder is in the key of every record, so the first round runs nearly everything again.
- **Open:** the last box, the count of a day.
- Not run: whole suites with the gate, `pnpm check`.

### 2027-01-02T04:04Z · a091-successor-2 (obj-O3) · review (code dd1eaac14, branch `tsl/O3-join`, on main e058fc58c)
- **A fourth commit, with a revert of its own:** dd1eaac14. A line of the recorder's log that the reader does not understand takes the key of the test file, and its reason names the line. Until now the reader passed over such a line.
- **Two new rows.** One is about such a line, and is red with the old reader. In the other a program joins the users and a kind that nobody here has judged, the host name: no key. It is red when the recorder lets that kind through. A call that is newer than the recorder's table, and `io_uring`, had their rows before: the program gets "no such call".
- **The three wall files that keep no key,** compared inside one run with the first three commits: the lists are the same in all three, none has a key, and none was red.
  - `lean-wall`: it lists the processes of the machine, and reads a build of Lean that is not made from the sources.
  - `lean-wall-reach`: these two, it asks how full a disk is, and connects to two sockets of the system.
  - `lean-wall-trial`: it asks how full a disk is, lists the processes of the machine, and looks behind mounts at files whose place is not known.
- **All files that the second part changes are compared; for the other 987 of the 1,016 this is an argument and no measurement.** The second part changes one thing: a `setns` that names only the users or the processes is no reason any more. With the first two commits every `setns` in a log took the key. 29 files had no key for that, and all 29 are compared now: 26 among the 36, and the three above. The other 987 had a key, so they made no such call, and the second part changes nothing for them.
- **What holds it later.** The net runs every test file whose record is in use once a day with nothing kept, and its result must be the one of its record. It compares results and not lists, and it does not see files without a key; those run in every check. After this landing the first round has no older record to compare with, so the net begins with the records of that round.
- **Green on dd1eaac14:** the nine quick checks; the 30 test files about the records, 1,084 rows passed and 1 skipped.
- **Review** by a4acaf9379d5cf3d7: yes for dd1eaac14, on condition of these checks.
- **Open:** the last box, the count of a day.
- Not run: whole suites with the gate, `pnpm check`.
