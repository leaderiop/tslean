---
id: T-P6-125
title: "A slow check-step's green result is reused in another worktree: the hash no longer holds the worktree's path"
phase: P6
lane: process
status: in-progress
owner: wf140-impl-T-P6-125
claimed_at: 2026-12-24T10:36Z
size: S
priority: critical-path
depends_on: [T-P6-118]
human_gate: null
touches:
  - "scripts/lib/step-record.mjs"
  - "tests/step-record.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-125 — A slow check-step's green result is reused in another worktree

> **Filed 2026-12-24 by the orchestrator**, from the timed full check of `main` ddcbd4292 after the speed tasks.

## Goal
Steps 71-census-freshness, 80, 81, 88 and 90 are reused in a new worktree with the same content, as `scripts/lib/step-record.mjs` says ("a result recorded in one worktree answers in another").

## Why
- In a new worktree at ddcbd4292 only step 51 was reused. The other five ran (460 s together, load mean 42), although only test files and `vitest.config.ts` had changed since the full check of T-P6-118's second review (tree 8c33db7d0).
- Cause: `TS_LEAN_FILES` holds `node_modules/.bin/tsc` and `packages/*/node_modules` (with `packages/front/node_modules/.bin/tsc`). pnpm writes the absolute path of the worktree into these launchers (`export NODE_PATH="/…/<worktree>/node_modules/…"`). `cmp` shows the two files differ between worktrees; in `packages/*/node_modules` and in the declared `.pnpm` packages `diff -r` shows no other difference. Step 51 declares no `node_modules`, which is why it is reused.
- `stepHash` of step 80 differs between two worktrees whose inputs are otherwise equal.

## Instructions
1. In the hash, replace the worktree's own root by a fixed marker, only in pnpm's launchers (files in a `.bin` directory below `node_modules`). The rest of the file stays hashed. Do not drop the launchers from the inputs: a changed launcher must still make the step run. A launcher that points into **another** worktree must not get the same hash.
2. Mind a root that is a prefix of another path (`tslean` and `tslean-pro`).
3. Check each of the five steps for any other part that differs between two worktrees (tools, values, variables such as TMPDIR), and fix it in the same way or say why it must differ.

## Acceptance criteria
- [ ] `npx vitest run tests/step-record.test.ts` → exit 0, with a test of two roots that are equal but for the path in the launcher (same hash), a launcher changed elsewhere (other hash), a launcher that leads into another root (other hash), and a root that is a prefix of another
- [ ] For each of the five steps, `stepHash` is equal in two real worktrees at the same commit, with both values in the handoff
- [ ] One real reuse across two worktrees is shown: record in the first, `REUSED` in the second
- [ ] Hand-applied mutants of the replacement, each killed
- [ ] `node scripts/check-plan.mjs` exits 0
- [ ] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5)

## Pitfalls
- A hash that leaves out too much hides a failure. When in doubt, the step runs.

## Out of scope
- New steps that opt in (T-P6-123).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
