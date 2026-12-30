---
id: T-P6-715
title: "Commits made under the lock that make the plan red do not stay on main"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-30T16:17Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/main-lock.mjs"
  - "scripts/with-main-lock.mjs"
  - "tests/with-main-lock.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-715 — A red plan does not stay on main

> **Filed 2026-12-30T16:17Z under PROTOCOL §16** (O7) on the coordinator's order.

## Goal
`node scripts/with-main-lock.mjs` leaves main as it was when the command made the plan red.

## Why
On 2026-12-30 a task file with a priority that the plan does not know came to main (c31a9d18c). The script saw it and said so (T-P6-453), but the commit stayed, and the watch of main stopped at it.

## Scope
1. When the plan is red after the command, main goes back to where it was, before the lock is released. The commits stay under a name that is printed, so nothing is lost.
2. A plan that was red before may be repaired in steps: commits stay when they bring no error that was not there.
3. What cannot be taken back safely stays and is said: another branch in the primary checkout, a main that does not come after the old one, local changes to the same files.

## Acceptance criteria
- [x] A row for each point of the scope, and one that untracked files and changes in other files of the primary checkout are untouched.
- [x] No file of the record keys is changed.

## Handoff log
### 2026-12-30T16:50Z · obj-O7-rev-421 · claimed → review
- **Did:** `scripts/with-main-lock.mjs` takes main back when the command's commits bring an error to the plan. The commits stay as `refs/tsl/taken-back/<commit>`.
- **How:** `git reset --keep`, never `--hard`: it refuses where a file that is not committed would be written over.
- **What is judged:** the commits alone, in a work copy in the folder of temporary files, only when the checkout says red. On a busy machine the copy took 19 s, the check itself 1 s. A plan that is right costs nothing more than before.
- **Main stays, and is loudly said to be red,** when: part of it is on origin/main; the checkout is not on main; main does not come after the old one; the lock is not held any more; main has moved since the command; a file that is not committed would be lost; the error is only in such a file; no work copy could be made; the commits got no name. A row for each.
- **It stays too** when the plan was red before with the same errors: a red plan can be repaired in steps.
- **Not done: a check before the commits reach main.** A command is promised the primary checkout, on main, and many scripts go there by its whole path; in a work copy their commits would go past the check.
- **Not caught:** origin/main is known as of the last fetch or push from this repository. A merge by `scripts/gate.mjs --merge` takes the lock itself and has its own check.
- **Deliberate mistakes: none,** as the script also ends processes.

### 2026-12-30T17:14Z · obj-O1-rev-262 · review → done
- **Did:** read the whole change, approved. No mistakes planted, as the script also ends process groups: that the rows catch a wrong condition is READ, not shown.
- **The errors before and after are compared line by line.** That is right for the real check: `scripts/check-plan.mjs` prints one line for each error and no line with their number, so a step of a repair does not look like a new error. An error whose words change with a step does, and the step is then taken back.
- **The watch of main does not see the commits in between:** it waits while the lock is held (`sentinel.sh`, line 11) and reads main after that.
- **`git worktree remove --force`** and the `rmSync` after it remove the link to the packages, not what is behind it (read; the author saw it by hand).
- **The moment between the last look at main and the reset** is real and very short, and only somebody who does not use the lock can fall into it. Accepted. Cheap to say aloud, with the next change here: `git reset` leaves the old tip in `ORIG_HEAD`; when that is not `after`, name it.
- **To know:** a file that nobody had committed, and that the command itself commits, is gone from the checkout after the way back. It is in the commits under `refs/tsl/taken-back/`.
- **Older than this change, not a condition:** a signal that comes after the command has ended still sets the timer that sends SIGKILL to the command's group 10 s later, when that number could belong to somebody else. The judging of the commits makes the time in which that can happen longer. To repair with the next change of this file: no timer once the command has ended.
- **Run by me on 19cefce4b:** `with-main-lock` and `test-tree-purity` 77 of 77; `static-steps`, `guards`, `source-readers`, `source-rows` 0.
- **Not run:** the script against the real main, `pnpm check`. Whole suites: in the gate.

### 2026-12-30T17:36Z · obj-O7-rev-421 · done → review
- **Did:** the two points that the review left for the next change of this script, on the coordinator's order. They land alone, ahead of T-P6-714.
- **A signal after the command has ended** starts no timer and ends nothing. The script says that it came, ends what the command left in its group as before, and keeps the command's exit code.
- **Whose group** (`groupOfCommand` in `scripts/lib/main-lock.mjs`): until the script has seen the command's exit the number is the command's, and every signal goes there. After that its first process is gone, and the number is given again only when the whole group has ended. So a process that has it as its own number is another program, and gets nothing.
- **No start time is compared,** other than ordered: that would ask `ps`, and when `ps` fails a signal would no longer reach the command (question of the reviewer on e256c83ac). `kill(pid, 0)` starts no program.
- **A commit made without the lock right before the way back** is named with its whole hash, and kept as `refs/tsl/taken-back/<hash>`.
- **The row "the lock is somebody else's by now"** had a race, also in the approved text: red 4 times in 20 on 7bf5a9758, 0 in 20 since c3b8c29e0, which the reviewer has approved by itself.
- **Checked on bda6a914f:** `tests/with-main-lock.test.ts` 47 of 47 on this content; `static-steps`, `guards`, `source-readers`, `source-rows` 0.
- **Not shown:** that the new rows are red with the old script; it was not run with them. A number that is really given again is not produced: those rows have a `kill` that only notes.
- **Left:** a moment between the question and the signal, and the case that the number was given again and its new first process has ended too while others of its group run.
- **Deliberate mistakes: none,** as the script ends processes. Please none in the review either.
- **`touches`** on main has `scripts/lib/main-lock.mjs` since ab31a5a90. No file of the record keys is changed.

### 2026-12-30T17:40Z · obj-O1-rev-262 · review → done
- **Did:** read the four commits after 7bf5a9758, approved. No mistakes planted, as the script ends processes: that the rows catch a wrong condition is READ, not shown.
- **Whose group:** right by reading. Until Node has told of the exit, the number is the command's. After that its first process is gone, and Linux gives a number again only when no process and no group has it. So a process with that number of its own is another program. What stays is what the author names, and a moment between the question and the signal.
- **A signal that comes after the command has ended** no longer changes the exit code and starts no timer. What the command left in its group is still ended.
- **`ORIG_HEAD`** is asked right after the reset, and the commit that went back with the others gets a name.
- **Run by me on 4efcb83d6:** `with-main-lock` 47 of 47; `static-steps`, `guards`, `source-readers`, `source-rows` 0. c3b8c29e0 alone on 7bf5a9758: its row red 0 of 10, the file 40 of 40.
- **For the landing:** 4efcb83d6 changes `.plan/TRACKER.md` too. It is generated: make it anew on the join.
- **Not run:** `pnpm check`. Whole suites: in the gate.
