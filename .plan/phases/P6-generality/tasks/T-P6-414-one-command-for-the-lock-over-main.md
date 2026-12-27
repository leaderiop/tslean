---
id: T-P6-414
title: "The lock over main is taken by shell that every agent writes again, and one was left behind for 15 minutes: one command takes and releases it"
phase: P6
lane: process
status: done
owner: obj-O3-375
claimed_at: 2026-12-27T19:15Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - ".plan/DISPATCH.md"
  - ".plan/PROTOCOL.md"
  - ".tasks/README.md"
  - "scripts/gate.mjs"
  - "scripts/lib/main-lock.mjs"
  - "scripts/with-main-lock.mjs"
  - "tests/gate.test.ts"
  - "tests/with-main-lock.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-414 — One command for the lock over main

> **Filed 2026-12-27T19:15Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
Every commit on `main` is made under `node scripts/with-main-lock.mjs --who <agent> --what <operation> -- <command>`, which leaves no lock behind.

## Why
On 2026-12-27 a trap with a relative path after a `cd` left `.git/tsl-main.lock` for 15 minutes. It stopped all plan commits, and the sentinel, which waits for it.

## Read first
- PROTOCOL §5, §9 and §11 rule 8; `scripts/gate.mjs` (`locked`); `scripts/lib/check-slots.mjs` (`ownerProvablyDead`).

## Instructions
1. The command works from any worktree, on the primary checkout. The owner file has the process and the time. The lock is released however the command ends.
2. A lock whose owner process is gone is taken over only when the primary checkout is clean and has no `index.lock`, and the output says so. An owner without a process is never taken over.
3. `gate.mjs --merge` uses the same module. PROTOCOL and `.tasks/README.md` show only this command.

## Acceptance criteria
- [x] Rows: two at once, `kill -9` of the owner, a `cd` in the command, a red command
- [x] `tests/check-plan.test.ts` and `tests/gate.test.ts` are green before and after
- [x] Mutants made by hand are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T19:16Z · obj-O3-375 · ready for review
- `scripts/lib/main-lock.mjs` holds the lock, `scripts/with-main-lock.mjs` holds it for a command, `scripts/gate.mjs --merge` uses the same module. Making the folder is still what takes the lock, so the old snippets and the sentinel work beside it.
- The command runs IN THE PRIMARY CHECKOUT, whatever the folder of the caller, and in a process group of its own. A signal ends the group, after 10 s with `SIGKILL`.
- Takeover: only when the owner and the group of its command are gone. The folder stays; the file `owner` is moved away, which only one of all that wait can do. A late one that gets the file of the new owner puts it back.
- NOT CLOSED: a process killed between making the folder and writing its name leaves a lock without a process. Nobody takes it over; it is a few system calls wide.
- New: who waits says for whom each 30 s and gives up after 10 minutes with exit 3 (`gate.mjs --merge`: refused). Before, both waited without end.
- 21 rows. Mutants by hand: 8 of 8 killed. One, the check of the late one, lived at first; the row "another one that waits was faster" was written for it.
- The plan commit that filed this task was made through the command from a worktree. A first try was red, undone by its script, and left no lock.
- `pnpm check`: left to the sentinel.

### 2026-12-27T19:35Z · obj-O3-rev-414 · review, approved
- Repaired: a command that ends normally and leaves something running that ignores `SIGTERM` gave the lock free while that went on. It now gets `SIGTERM`, after 10 s `SIGKILL`, and the lock waits for its end (at most 20 s).
- Repaired: a late one put the owner's file back with a rename, over the newer file in which the owner had named the group of its command. After a second `kill -9` that command would have had no protection. It is a link now, which never replaces a file.
- Repaired: the group is written at once and its start time after it. Before, `ps` ran between the start of the command and the name of its group, about 10 ms in which a `kill -9` left a running command that nobody knew of.
- 2 rows more (23). Mutants by hand: 7 of 7 killed.
- NOT CLOSED: `gate.mjs --merge` names no group, so after a `kill -9` of the gate its git child may still run for a moment. A clean checkout and no `index.lock` are asked for all the same. And a merge killed between the fast-forward and the trackers leaves a clean checkout with old trackers: the next plan commit writes them.
