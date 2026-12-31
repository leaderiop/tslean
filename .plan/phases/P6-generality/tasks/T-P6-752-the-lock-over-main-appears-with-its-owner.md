---
id: T-P6-752
title: "A holder of the lock over main that is killed at any moment leaves a lock that the next one can take over"
phase: P6
lane: process
status: done
owner: obj-O7
claimed_at: 2026-12-31T00:25Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/main-lock.mjs"
  - "scripts/with-main-lock.mjs"
  - "tests/with-main-lock.test.ts"
  - "tests/check-slots.test.ts"
  - "tests/fixtures/main-lock-before-752.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-752 — The lock over main appears with its owner, and goes in one step

> **Filed under PROTOCOL §16** (O7) on the coordinator's order. Found by reading, in the look at the other locks for T-P6-750.

## Goal
Whenever a process that has the lock over `main` or is taking it over is killed, the next one gets the lock. Two never have it together.

## Why
`withMainLock` makes the folder `.git/tsl-main.lock`, and writes `owner` into it after that. The release removes `owner` first and the folder second. A takeover moves `owner` away and then writes its own. A process that is killed between two such steps leaves a folder without an owner. Nobody can tell that this one is dead, so it is never taken over: every commit on main and the sentinel wait until somebody removes the folder by hand.

## Scope
1. The lock and its owner appear in one step, and the lock goes in one step.
2. A takeover that was killed half way can be finished by the next one.
3. Copies of the old code in other worktrees use the same lock for a while. New and old together must also never both have it.
4. The sentinel asks `[ -d .git/tsl-main.lock ]`, and that keeps telling the truth.

## Acceptance criteria
- [x] Rows with many processes at once: never two holders, also when some are killed, and when old and new code compete.
- [x] A row for a kill between taking and naming the owner, one for a kill in the release, one for a kill in a takeover. The next one gets the lock in each; red before the change.
- [x] A lock without an owner that this code did not leave is still never taken over.
- [x] What killed processes leave beside the lock is cleared.

## Log

### 2026-12-31T01:11Z · obj-O7 · claimed → review
**How it works now** (`scripts/lib/main-lock.mjs`)
- *Taken:* a folder beside the lock gets the file `owner`. Then the lock appears as a link to it. To make a link fails when anything has the name. A rename of the folder would succeed onto an empty folder, which is what an older copy has for a moment before it writes its owner: two holders.
- *Given back:* the link gets another name, and then link and folder are removed.
- *Taken over:* one process at a time, by a `flock` on `.git/tsl-main.lock.turn`, which the kernel ends with the process. The old owner is moved to `moved`, compared with what was judged dead, and then the new one is put in place. A lock without `owner` that has `moved` was left half way, and the next one goes on: a dead owner in it is taken over, one who lives is put back.
- *Cleared:* each holder removes the folders beside the lock whose process is gone, but not the one in use.

**Why never two holders**
- Between processes of this copy: only one link can be made, and only one process at a time changes the owner of a lock that is there.
- With an older copy that takes the lock: `mkdir` fails on the link, and the link fails on its folder, also when that is empty.
- With an older copy that takes over: both move the file `owner`, which one of them gets. When it has moved the owner, this copy sees `dead-<pid>-…` and waits as long as that process lives. When this copy has moved the owner, the older one sees none and waits.
- An older copy that gives back removes `owner` first. This copy does not take a lock without an owner unless a `moved` or `dead-…` is in it. An older holder that has one of those took over itself, so its own `dead-<pid>` is in there, and it lives.

**What stays:** an older copy that is killed between `mkdir` and its owner, or while it removes, still leaves a lock that nobody can judge. That ends when the worktrees stand on this. The rule is unchanged that such a lock is never taken over.

**The sentinel** asks `[ -d .git/tsl-main.lock ]`, which follows the link. A row holds it. I read its script and changed nothing in it.

**Rows:** a kill at each of six moments while the lock is taken or given back, at three in a takeover, and with the file of a living owner in hand; the turn held by another process; the folder of an older copy that appears at the last moment. And a run of five that take the lock four times each, two of them older copies, next to two that are killed six times each. The older copy is a fixture, `tests/fixtures/main-lock-before-752.mjs`: it can go when no worktree has it any more.

**The row of T-P6-750** ("gives its place back in one step") passed its limit of 60 s once at a load of 100. It tried 200 times to meet the moment by chance. Now the release is stopped between its two steps, the other run takes the place, and the release goes on: once, in well under a second. With the old release it ends with the same ENOTEMPTY.

**Mistakes made on purpose**
Each red: the older copy in its place (six rows); taken by the rename of a folder; no turn; the moved owner not compared; one who lives not put back; an older takeover at work not waited for; the folder in use cleared; folders of living processes cleared; nothing cleared; given back in place; a begun takeover not seen; a lock without a name taken. Three of them were green at first (no turn, folders of living processes, given back in place) and have rows since.

**Run, green:** on 8ce25ea20: static-steps and source-readers; types of the tests; `check-slots`, `with-main-lock`, `gate-merge`, `gate-main-moved` and `fetch-nightly-report` with their records (182 rows); the row of `gate-together` on the lock; `check-gate-readers` (1,234 of 1,234).
**Not run:** `affected-tests.mjs --run`, the full check, and the lock with the real sentinel beside it.

### 2026-12-31T01:18Z · obj-O7 · review → review
**After the review of 8644559893 (obj-O1-rev-430)**, two faults of a takeover in a lock without `owner`, each with a row that was red before:
- *Two holders were possible.* An older copy that had moved the dead owner could write its own, start its command and be killed, all after this copy had seen no owner. This copy then wrote over that owner, whose command lived. Now the first owner of a lock that has none is put there with a link, which fails when one has appeared, and this copy goes back to waiting. The takeover that moved the owner itself uses the same way.
- *A stack trace in place of waiting,* when an older copy put a living owner back between two lists of the lock. The lock is listed once now, and an empty list means waiting.

**Run, green,** on a28f2d540: static-steps and source-readers; types of the tests; `with-main-lock` and `gate-merge` with their records (99 rows); `check-gate-readers` (1,234 of 1,234).

### 2026-12-31T01:21Z · obj-O1-rev-430 · review → done (head da81ea122)
  - **Did:** read the new `main-lock.mjs` whole against the old one, and followed each order of steps between two copies of the new code, and between a new and an older copy, with a kill at each step. Approved after one round.
  - **Acceptance:** all four criteria are met. Whole suites: in the gate.
  - **Tree:** a28f2d540 on dc7184144, own worktrees; da81ea122 changes the task file only.
  - **Probes:** none run. Two faults of 8644559893 found by reading: a takeover could write over the owner of an older copy that appeared meanwhile and whose command lived, so two would have held the lock; and a TypeError when an owner was put back between two lists. Both are repaired, with a row each that the author saw red. No mistake planted.
  - **Commands:** on 8644559893: with-main-lock, check-slots and gate-merge, 118 tests, exit 0. On da81ea122: with-main-lock and gate-merge, 99 tests, exit 0. Static steps on both: the partial run passed.
  - **By the author, not repeated by me:** source-readers, the types of the tests, check-gate-readers (1,234 of 1,234), the mistakes made on purpose, the other test files with their records.
  - **Not run by me:** the lock beside the real sentinel; I read the line of its script that asks for the folder, and it follows the link. The whole suites; `pnpm check`.
  - **Limits:** an older copy that is killed between making the folder and writing its owner, or while it removes them, still leaves a lock that nobody takes over. This ends when no worktree has the older copy.
  - **Recordings, regenerated artifacts, flakes, baseline-only:** none.
  - **Valid for:** da81ea122, and each rebase of it whose range-diff shows only equal commits.
