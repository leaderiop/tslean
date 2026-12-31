---
id: T-P6-759
title: "The list of the lost lines reads each content once and in parts, so that a branch that was often laid anew is judged"
phase: P6
lane: process
status: claimed
owner: obj-O5
claimed_at: 2026-12-31T02:17Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/check-lost-lines.mjs"
  - "tests/check-lost-lines.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-759 — The list of the lost lines on a branch that was often laid anew

> **Filed 2026-12-31T02:17Z under PROTOCOL §16** (O5) on the coordinator's order. Found by a506a7f575ffdb1ad.

## Goal
`node scripts/check-lost-lines.mjs` gives its list for every branch, whatever number of earlier versions its commits have.

## Why
On `tsl/T-P6-740-R7-8` and `tsl/T-P6-751-R7-8` it stops with `git cat-file --batch -z: spawnSync git ENOBUFS`. So the branches that were laid on another base most often are the ones that nobody judges. Measured on the first: one question for 19,516 files of 122 trees, 1,127 MiB, over the limit of 1 GiB. They are 366 different contents of 22.8 MiB: the same file is asked for once for each tree. No recording is among them.

## Scope
1. The names of the files are resolved first, and each content is read once.
2. The contents are read in parts, so that no answer of git comes near the limit.
3. What git cannot answer still ends the script with an error.

## Acceptance criteria
- [ ] A row: a file that no base changed is read once, however many trees have it. Red before the change.
- [ ] Rows: the list is the same when it is read in small parts; an error of git in the middle ends the script.
- [ ] Both branches of the finding have their list. A branch that was judged before has the same list as before.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
