---
id: T-P6-729
title: "A check says before it runs anything that its installed packages are not those of a fresh installation; a gate and main's check stop there"
phase: P6
lane: process
status: review
owner: obj-O3
claimed_at: 2026-12-30T20:29Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/required-tools.mjs"
  - "scripts/same-installation.mjs"
  - "tests/required-tools.test.ts"
  - "tests/same-installation.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-729 — Old packages are said before a check

> **Filed 2026-12-30 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order.

## Goal
No check runs for long on installed packages that make every record of the other worktrees count as changed.

## Why
- `pnpm install --frozen-lockfile` leaves packages of an older lock file in `node_modules/.pnpm` and says "Already up to date". The content of `node_modules` is a part of every key (`installedPackages` in `scripts/lib/record-key.mjs`).
- `tsl-sentinel` had 22 such packages. No record of a landing place counted there, and none of its records counted elsewhere. After a fresh installation (2026-12-30 21:20) main's check of d01543191 reused 1,066 of 1,223 files, all from other trees.
- Of 157 worktrees with the lock file of that day, the 85 that were installed from nothing all have one value. 42 have another one, and 30 of these share the old value of `tsl-sentinel`. So "a value nobody else has" does not find it.

## Scope
1. The measure is an installation made from nothing: `lock.yaml` of `node_modules/.pnpm` was written within minutes of the birth of that folder and equals `pnpm-lock.yaml`. In the 157 trees the longest such time is 153 s, the shortest of an update in place 1,072 s. A copied `node_modules` is no measure.
2. Each command that asks the records writes the value of its worktree beside those of the others with the same lock file and `package.json` files.
3. A tree updated in place whose value is that of no fresh one is named, with the way to repair it. A landing's gate and main's check stop; every other command goes on.
4. A fresh installation never stops. When two fresh ones differ, it is said.
5. No script that is in every key changes, so no record ends.

## Acceptance
- [x] Rows for: the same value; another value in a tree updated in place, also when other old trees share it; no fresh one known yet; a fresh one that differs; a copied tree; a landing and main's check stop, a run by hand goes on.
- [x] On this machine: a tree with the old value of `tsl-sentinel` is named, a fresh one is not.
- [ ] `pnpm check` exits 0

## Handoff log
- 2026-12-30 (a091-successor-2, obj-O3): to review, code at 36c47af67.
  - `withoutTools` of `scripts/lib/required-tools.mjs`, which the gate, the gate for several branches, `run-check.mjs` and `test-record.mjs` ask before anything else, starts `scripts/same-installation.mjs`. So none of those four files changes, and none that is in every key.
  - The notes stand in `~/.cache/tslean/installations/<lock file and package.json files>/<worktree>.json`. Cost: 0.6 s for each such command.
  - Who stops: `mayGoFirst` of `scripts/lib/memory-scope.mjs`, a gate that judges a whole change and what the sentinel starts. The row that a run by hand goes on asks `ending` directly, since the test itself may run below a gate.
  - Not found by it: old packages while no fresh installation for this lock file has asked yet. The first gate or check of a fresh tree ends that.
  - Run by me on 36c47af67: static-steps, source-readers, both test files (18 rows), `check-gate-readers.mjs --any --since 0`, step 61: green. Before that the new file was red alone three times: its rows took the calendar, which that run moves; they take the time of the files now.
  - On this machine: `tsl-O1-loaders-mut` is named; `tsl-O3-713` and `tsl-landing-1` are not.
  - **No planted mistakes: they need the user's word, which this task does not have.** Not run: a whole gate, a full check (left to the sentinel, §9.2).
