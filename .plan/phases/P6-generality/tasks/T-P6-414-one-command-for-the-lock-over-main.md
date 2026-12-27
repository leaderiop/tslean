---
id: T-P6-414
title: "The lock over main is taken by shell that every agent writes again, and one was left behind for 15 minutes: one command takes and releases it"
phase: P6
lane: process
status: claimed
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
- [ ] Rows: two at once, `kill -9` of the owner, a `cd` in the command, a red command
- [ ] `tests/check-plan.test.ts` and `tests/gate.test.ts` are green before and after
- [ ] Mutants made by hand are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
