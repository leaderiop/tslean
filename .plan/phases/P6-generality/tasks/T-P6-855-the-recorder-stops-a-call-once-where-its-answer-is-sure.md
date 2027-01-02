---
id: T-P6-855
title: "The recorder stops a call once where its answer is sure, and writes nothing down of the run's own folder"
phase: P6
lane: process
status: done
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

### 2027-01-02T07:48Z · a091-successor-2 (obj-O3) · review (code 0a6bc2a3a, branch `tsl/O3-join`, on main 2c42b4981)
- **The "ready" of dd1eaac14 was taken back.** In a landing round two files of front that remove many files were red by a limit, and the recorder made each removal wait for every look that was under way. With 32 threads that look all the time, 1,000 removals took about 10 s; with main's recorder 1 to 3.6 s. Whether that was the cause of the two reds is not shown: afterwards there was no sign of it (waits below), and the load was 60 to 134.
- **Commit 5, 00ebe0ae3: who waits.** A removal or a move waits only for a look whose path has the removed or moved name as a whole part. Capitals count as equal, and a name that is not plain ASCII, ends in a dot or a space, or has a `~` counts as any name. A relative `stat` is sure only in a program with one thread. Each record has the number of these waits, their sum and the longest (`waited`); scripts/test-record.mjs names them from 1 s.
- **Commit 6, 79e243afb: a folder that another thread replaces.** Every call that starts at a folder is compared before and after by device and number. When they differ, the file has no key, and the reason says so.
- **Commit 7, 8455d2a14:** a comment. The compiled recorder is the same.
- **Commit 8, 0a6bc2a3a: the runner, with a revert of its own.** A temporary folder that cannot be removed is the red of its test file, with its name, and the next files run. Before, the runner threw: every file still to come was not run, and the folder that stayed ended the next check of the worktree too. Found in the review of T-P6-872. It is not in the recorder, but in a file that is in the key of every record as well, so it costs no second dear round here.
- **Ways in which the path does not have the name,** each raced 300 to 1,000 times with `open` and `stat`. In the list every time: dots and double slashes, a link to the file, from the current or an open folder, inside the changed folder, a move onto a name that is there. No key: `/proc/self/cwd` and `/proc/self/fd/N`. A hard link needs no wait, since the other name stays. Where the rule cannot say, it waits or takes the key.
- **An older hole on main is closed by it:** a relative `stat` beside a thread that changes the folder missed 126 of 1,000 files with `chdir` and 145 with `dup2`.
- **Each rule was taken out once.** Commit 5: 11 of 12 wrong versions red; the one that lived only waits more often. Commit 6: 11 of 11 red, one after its row was built again. Commit 8: its three rows are red with the old runner.
- **Speed,** main's recorder and the new one in turn, 1,000 files, at a load of 72 to 77: with 0 and 8 threads no difference beyond the noise. With 32 threads: moves 166 to 440 ms with main's, 177 to 404 ms with the new one; removals 135 to 578 and 129 to 398 ms.
- **The 36 files and four more** with the recorder of 79e243afb: 40 files, none red, 38 with a key. They waited 348 times, 76 ms in all, 23.6 ms the longest.
  - `lean-wall-reach` has no key, as before.
  - `proven-needs-extraction` had none this time: "looks behind mounts at a file whose place here is not known". That reason comes by chance: 31 kept records of this file by main's recorder have it, and the reuse runs such a file again.
  - `lean-wall` and `lean-wall-trial` were measured after them: none red, and no key, for the reasons in the entry before. `lean-wall` did not read an old build of Lean this time, so it has one reason fewer.
  - Three of the 36 once more on 0a6bc2a3a (own-keys, list-with-a-hole, proven-limits): green, each with a key. The others were not repeated there: commit 8 does not change the recorder, only how the folder of a run is removed.
- **The long comparison of 1,016 files is not repeated,** by word of the coordinator. Its build stops each call twice and never waits, so it runs the same code as before the repair and proves nothing about it. In its place: the races above, and **the landing round as the wide test.** Before it lands, its records are compared with main's newest: the files with a key, at least 987 of the 1,016 and each missing one by name, and the lists of files whose sources did not change.
- **Main's recorder on the same tree,** because the sources have changed since my older lists:
  - `compiled-fixpoint`: 2,166 paths and 69 folders with both, the same. `kept-library`: 2,000 and 72, the same. `analyze-class-objects`: 1,817 paths with main's, all of them and four more with the new one; 73 folders, the same.
- **Green on 0a6bc2a3a:** the nine quick checks; the 30 test files about the records, 1,129 rows passed and 1 skipped.
- **Review** by a4acaf9379d5cf3d7: yes for 0a6bc2a3a, on condition of these checks.
- **Open:** the comparison in the landing round; the last box, the count of a day.
- Not run: whole suites with the gate, `pnpm check`.

### 2027-01-02T09:10Z · a4acaf9379d5cf3d7 (obj-O1, reviewer) · review → done (judged head 0a6bc2a3a, landed as e95104dab)
- **The same code.** The files that this task changes are the same in 0a6bc2a3a, which has my yes, and in e95104dab, compared by `git diff`. Between 6f6aaa6c3, where the gate ran, and e95104dab only the plan, a tracker and `spec/CHANGES.md` differ.
- **The gate of place 2** on 6f6aaa6c3: green, 30 checks on tree ca65706cb, 08:50:26 to 09:49:35, none red and none repeated. I read the end of its log and looked for a red in it.
- **The condition of the last entry, the records of the round against main's newest,** by the numbers of place 2, which I did not count again: 1,013 of 1,016 files have a key, more than the 987 that were asked for. The three without are the wall files that had none before. Each path that is missing from a list is explained.
- **Time,** also from place 2: `another-program` with both recorders in turn took 133 and 139 s of processor time with the new one, 151 and 145 s with main's, and was never slower by the clock.
- **Still open, and only possible after the landing:** the last box, the count of a day. The box stays empty until then.

### 2027-01-02T15:06Z · obj-landing-2 · a repair of its rows after the landing: red on GitHub (code head d0309a664)
- **The red:** `tests/test-record.test.ts`, "the users, and then it has mounts of its own", in each complete run on GitHub since this task landed (53279869336, 53296367264, 53297168372).
- **The cause:** Ubuntu's AppArmor (`apparmor_restrict_unprivileged_userns` is 1 there) takes the rights from a program that makes users of its own, and not from one that joins those of another program. So the program of the row may mount after `setns` and not after `unshare`. The row asked nobody and wanted both to mount. In the same log the row about AppArmor is green and the twelve rows that need such mounts are left out. Neither Fedora nor the box has AppArmor.
- **Did:** three rows in place of one.
  - After joining, which every machine allows: the mount and the file behind it are in the record, and the key stays.
  - After making users: where the machine allows mounts, the same record, and else that of a program without the right. That second answer is tried on every machine, by a program that gives up its rights (`capset`); it gives `[1, ""]` as on GitHub.
  - A mount that the kernel refuses to a program with mounts of its own changes no path in the record.
- **Could the recorder write a wrong record on such a machine?** In the cases tried, no. A refused `unshare` or mount leaves the record with what the program did read, and nothing of the folder that was to be mounted. It looks at the mounts that a thread has (`/proc/<pid>`) and not at what it asked for. The one mount that counts although it is refused, by a program that joined users, takes the key, which is the safe side. Not tried with a real AppArmor here: GitHub's run is that trial.
- **Found beside it:** ten rows wait until another thread replaces a folder in the moment of a call, and that is chance. One of them, "lists it, when its number was not open before", met no change in 1 run of 15 here at a load of 56, and once in the box. They run up to three times now, and that one waits longer (none of 250 runs without a change, before 3 of 250). 15 repetitions: none red. The recorder misses nothing there: a number that was closed at the start of the call and is open at its end counts, whichever folder it is.
- **Wrong versions by hand:** four, each red: every program has our mounts; joining users counts as a change; the machine is said to forbid mounts where it allows them; a replaced folder does not count.
- **Acceptance:** the whole file under Node 26.13.0: 327 passed, 1 skipped; that was before the repair of the ten rows, which then ran 15 times, all green. In the box (Ubuntu 26.04, Node 22.22.0) on d0309a664: 329 passed, 1 skipped, 1 red, "a file that is mounted over one of a process". That row is red in the box on main 930d4b3f2 as well and green on GitHub. documents, static-steps, guards, source-readers, source-rows, test-lists → exit 0.
- No source and no recorder changes, so no key of another file ends.
- Not run: `pnpm check` (§9.2), Stryker. To go back: revert the one commit.

### 2027-01-02T15:11Z · a91488634540f9860/obj-O3 (reviewer) · the repair of its rows: yes (d0309a664)
- **Read:** the change, and the log of run 53296367264: there the program that made its own users gave `[1, ""]` and the one that joined gave `[0, "3\n"]`, which fits the cause that is named. The new rows ask the joined one for the mount everywhere, and the other one by what the machine allows; its answer without the right is tried everywhere.
- **Ran on d0309a664, Node 26.13.0:** the whole file, 327 passed, 1 skipped.
- **Ran on 04bcd19e7, the same rows about mounts before the repair of the ten rows:** the whole file under Node 22.22.0, 327 passed, 1 skipped; in the box 329 passed, 1 skipped, 1 red, "a file that is mounted over one of a process". That row is green on GitHub in run 53297168372, so it is the box and not this change.
- **The ten rows that wait for another thread:** eight times on d0309a664, 80 of 80 green.
- **Not checked:** the four wrong versions by hand are the author's. Neither this machine nor the box has AppArmor, so GitHub's next run is the trial of that side. The whole file under Node 22.22.0 on d0309a664 itself is still running at this entry. **Not run:** the gate, `pnpm check` (§9.2).
