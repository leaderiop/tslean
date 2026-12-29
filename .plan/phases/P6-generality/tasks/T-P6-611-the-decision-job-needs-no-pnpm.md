---
id: T-P6-611
title: "The job on GitHub that decides which checks run no longer looks for pnpm, so a push of task files runs the plan checks"
phase: P6
lane: process
status: review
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
- [x] The row is red on the workflow of today
- [x] Both jobs played in fresh clones with Node 22.22.0
- [ ] The first plan push after the landing is looked at on GitHub, with its time
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T07:28Z · obj-O3-rev-409 · ready for review at b1354f71f
- **The repair:** `package-manager-cache: false` at `setup-node` in the job `scope`. The name is the one that the log of the red run shows with the value `true`.
- **How it was missed:** T-P6-601 was tried here by its script and its rows, never as a job. Its rows look at conditions and commands, not at what an action does by itself.
- **The row:** in every workflow, a job that sets up Node has pnpm before it, or keeps no packages. On the workflow of today it is red and names `check.yml: scope`.
- **Both jobs played here**, with Node 22.22.0 from nodejs.org (checksum compared), an empty home and no Lean. The deciding job, in a clone without the texts of the files, gave `plan` for a push of one task file, and the summary. The other installed the packages from the store of this machine and ran `plan-checks.mjs`: 338 of 338, 20 s with the install.
- **Not played:** the actions themselves (`checkout`, `setup-node`, `action-setup`) and the download of the packages. Only GitHub can show those.
- **Run:** ci-scope and nightly-workflow 79 of 79. Not run: the gate, `pnpm check`.
