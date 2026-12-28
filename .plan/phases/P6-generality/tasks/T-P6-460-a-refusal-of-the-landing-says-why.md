---
id: T-P6-460
title: "Who waits for the lock of a killed owner is not refused for the git status of another, and the gate names the missing lines of an earlier landing and the commits that changed them"
phase: P6
lane: process
status: claimed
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
- [ ] Rows for 1 and 2, red before; hand mutants
- [ ] The answer to 3
- [ ] The message for the case of T-P6-421, made on the real history
- [ ] What the change does to the stored test records
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A `git status` that somebody else runs in the primary checkout at the moment a lock is taken over.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T02:45Z · obj-O7-rev-421 · filed and claimed
- Lands after T-P6-419 and what goes with it (landing 3), and after T-P6-453, which changes `gate.mjs` and `tests/with-main-lock.test.ts` too.
