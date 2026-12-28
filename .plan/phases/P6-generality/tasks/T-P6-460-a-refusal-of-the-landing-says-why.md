---
id: T-P6-460
title: "Who waits for the lock of a killed owner is not refused for the git status of another, and the gate names the missing lines of an earlier landing and the commits that changed them"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-28T02:45Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/lib/main-lock.mjs"
  - "scripts/lib/gate-rebase.mjs"
  - "scripts/gate.mjs"
  - "scripts/gate-together.mjs"
  - "tests/with-main-lock.test.ts"
  - "tests/gate.test.ts"
  - "tests/gate-together.test.ts"
  - "tests/support/gate-world.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-460 — A refusal of the landing says why

> **Filed 2026-12-28T02:45Z under PROTOCOL §16** by obj-O7-rev-421, on the coordinator's order. Two findings of the landing of T-P6-412, 421 and 432.

## Goal
Nobody is refused the lock for what another waiter does, and who has to judge an earlier landing reads the lines and the commits in the message.

## Why
- The owner of the lock over `main` was killed and ten waited: one was refused with "the primary checkout is not clean: .git/index.lock". It saw the lock that the `git status` of another waiter takes to refresh the index. 2 refusals in 25 rounds of ten waiters, none with `GIT_OPTIONAL_LOCKS=0`.
- `gate.mjs --merge` stopped on 659a76dc6 of T-P6-421: "other commits changed the same lines since, so nobody can tell". The lines and the commits (1aafeabc5, da7478ede) were found by hand.

## Read first
- `takeOver` of `scripts/lib/main-lock.mjs`; `goneLandings` of `scripts/lib/gate-rebase.mjs`; the rows on an earlier landing in `tests/gate.test.ts`.

## Instructions
1. The lock: `git status` takes no optional lock. A row that fails before the repair by a fixed order of events, not by chance.
2. The gate: for each earlier landing that is not surely whole, the message names the lines that are missing, with their file, and the later commit that changed them. The same for lines that the landing removed and that are there again.
3. `--without` stays: the reason of a person is the last word. Decide, with a reason that a row shows, whether the gate may go on by itself when every missing line was changed by a later commit of a task.

## Acceptance criteria
- [x] Rows for 1 and 2, red before; hand mutants
- [x] The answer to 3
- [x] The message for the case of T-P6-421, made on the real history
- [x] What the change does to the stored test records
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A `git status` that somebody else runs in the primary checkout at the moment a lock is taken over.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T02:45Z · obj-O7-rev-421 · filed and claimed
- Lands after T-P6-419 and what goes with it (landing 3), and after T-P6-453, which changes `gate.mjs` and `tests/with-main-lock.test.ts` too.

### 2026-12-28T03:05Z · obj-O7-rev-421 · claimed → review
- **The lock.** `takeOver` calls `git --no-optional-locks status`. The row lets git's own hook `post-index-change` say whether the index was written, which happens under `index.lock`: one takeover, no race. Red in 3 of 3 runs before, green after. Two older rows put a git of their own first in `PATH` and knew `status` only as the first word; they look at all words now.
- **The gate.** Under each earlier landing that stops it, the message lists by file the lines that are missing and the lines the landing had removed that are there again, each under the later commit of main that changed it, or "this branch". Five lines for each commit, then how many more.
- **May the gate go on by itself, when each line was changed by a later commit of a task? No.** The row "a rebase of another task that lost the landing" makes the loss: a branch of T-P0-02 made before the landing, rebased with the conflict resolved for its own side. Main then has one commit "T-P0-02: two" that changed the line, exactly as for a change that was meant (the row above it), and the message is the same. `--without` with the reason of a person stays.
- **The case of T-P6-421**, on 60af4b91f over 04de45a35, takes 2.8 s: it names 1aafeabc5 (T-P6-423) and da7478ede (T-P6-440), as found by hand, and also f563ad7d5 and 6fa56386b, which changed header rows of the spec, and the lines the branch itself changed. A generated file is listed like any other.
- **Hand mutants:** 7 on the message, 4 killed at once. One survived for want of a row; it is there now and kills it. Two showed code that was not needed, and it is gone.
- **Stored test records:** 8 that could be reused end, 145 s of test time (the newest records of 971 files). The tests of the gate have no record that can be reused.
- **Tests:** `with-main-lock` 24 passed; the rows on an earlier landing 16 passed; `gate` and `gate-together` whole on 35dce7f88: 141 of 142 passed. The red row is "runs the quick checks, then the build of Lean, then the others side by side", at a load above 80; it passed in the whole run before and 6 of 6 times alone. It asks two checks to overlap within 0.7 s and does not reach the changed code; which of its lines was red was not kept. The gate has not run.
- **Not changed:** a `git status` that somebody else runs in the primary checkout at the moment of a takeover still refuses. `gate-together.mjs` still sends to `gate.mjs --merge` for the lines.

### 2026-12-28T03:51Z · obj-O7-rev-421 · review → review, after the review by obj-O3-rev-409, and an addition of the coordinator
- **What was wrong in the entry above.** The list of missing lines was read from `git blame --reverse`, which ends at the first move: a line that was moved and later lost stood under the commit of the move, and whoever looked there saw a harmless one. Texts were a set, so a second copy that came back was not named. A line that was taken out and put back was called missing.
- **Now the lines are counted** in the file before the landing, after it and in what would land; a text stands under the last commit of main at which its number fell, or rose. What numbers cannot say (blank lines, places, a rename, the mode) gets a sentence that says so. The case of T-P6-421 names 9f07cf0c1 for the history row of `spec/README.md`, not 6fa56386b.
- **Rows:** nine by the number of a line, among them the three cases of the review, an umlaut in a name and an indentation. The eighteen histories of the reviewer give the right commits and lines.
- **Tests that measured an overlap by time.** Load alone could make seven rows red. Two were seen red: the checks side by side, and the stress part that had not begun. The others: the three places in the queue, the files that change under a check, the red stress part of `gate-together`, and two rows of the lock with one second to wait (five now). They wait for each other, or for what has to have happened. Three rows slept 2.5 s until a merge had probably reached its lock or the stress part; they wait until it says so. The pauses that are left stand before "nothing happened": load cannot make those red.
- **20 runs under load**, two at once, `CPUWeight=5` and nice 19, load 45 to 76: 27 rows each, all green. A first series of 20 at load 50 to 145 had one red run, the row of the stress part, which was then repaired; it is in the second series.
- **Hand mutants:** 13, all killed, 2 of them by rows added for them. Among them two, four and one lane in `gate.mjs`: the rows that no longer measure a time still see a wrong limit.
- **Not changed:** the lock takes a merge that was begun and changed no file (`MERGE_HEAD`) for a clean checkout, as before.

### 2026-12-28T04:05Z · obj-O7-rev-421 · review → review, the condition of the second look
- **Two copies that two commits lost** stood under the last of them, so the first loss was never named. Now a text stands under every commit that brought its number to a level from which it did not come back; the same for lines that are there again. With one copy nothing changes.
- **Rows:** the row on two copies expects both commits; two are new: a copy that was lost, put back and lost again stands under the last loss only, and two copies that two commits brought back stand under both. `tests/gate.test.ts` whole: 127 passed.
- **Left:** the rebase over T-P6-453, then the gate.

### 2026-12-28T07:45Z · obj-O3-rev-409 · review → done
- **review: approved**, the code at f7f02b8b5, over T-P6-453. The range-diff of the rebase: 8 of 8 commits equal.
- **The condition of the second look is met.** For each number between the one after the landing and the one now, the last commit at which the count fell past it is named; so one lost copy gives one commit, two lost copies give both, and a loss that was put back gives none. The branch itself is the last state, no longer a case of its own.
- **Run by the reviewer:** own histories on this head (a file deleted, CRLF, an indentation, a blank line, an umlaut, the mode, a line moved and then lost, a loss by the branch): each names the right commit, or says that numbers cannot tell.
- **Run by the author on this head:** `gate`, `gate-together` and `with-main-lock`, 194 of 194 passed. I did not run them or the mutants again; the gate runs the files.
