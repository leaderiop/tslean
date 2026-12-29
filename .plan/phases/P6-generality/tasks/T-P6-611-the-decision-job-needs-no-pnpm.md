---
id: T-P6-611
title: "The job on GitHub that decides which checks run no longer looks for pnpm, so a push of task files runs the plan checks"
phase: P6
lane: process
status: claimed
owner: obj-O3-rev-409
claimed_at: 2026-12-29T07:27Z
size: S
priority: critical-path
depends_on: [T-P6-601]
human_gate: null
touches:
  - ".github/workflows/check.yml"
  - "tests/ci-scope.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-611 — The job on GitHub that decides which checks run no longer looks for pnpm

> **Filed 2026-12-29T07:27Z under PROTOCOL §16** (O3) by obj-O3-rev-409, after the first plan push on GitHub. Owner: obj-O3-rev-409. Reviewer: ab8aa09ce4c03d8c2. Follows T-P6-601.

## Goal
A push that changes task files alone runs the plan checks on GitHub, as T-P6-601 meant it.

## Why
The first plan push after T-P6-601 (94fe210e1, run 52453859802) ran the whole check, 1 h 22 min. Its job `scope` was red before our script began: "Unable to locate executable file: pnpm". `actions/setup-node@v5` keeps the packages of pnpm by itself when `package.json` names pnpm (`package-manager-cache`), and that job installs none. Without an answer the whole check runs, as it should. The next nine runs that were looked at had the same.

So nothing went unchecked, but no push was shorter, and each has one red job more.

## Instructions
1. The job `scope` tells `setup-node` to keep no packages.
2. A row holds it: a job that sets up Node without pnpm says so.
3. Both jobs are played here before the landing, in fresh clones with the Node of GitHub.

## Acceptance criteria
- [ ] The row is red on the workflow of today
- [ ] Both jobs played in fresh clones with Node 22.22.0
- [ ] The first plan push after the landing is looked at on GitHub, with its time
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
