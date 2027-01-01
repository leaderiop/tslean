---
id: T-P6-841
title: "A round that stands on the other place's round says on which head"
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
size: S
priority: critical-path
depends_on: [T-P6-832, T-P6-833]
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "scripts/gate-together.mjs"
  - "scripts/check-plan.mjs"
  - "scripts/plan-checks.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "tests/check-plan.test.ts"
  - "tests/gate-stages.test.ts"
  - "tests/gate-together.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-841 — A round that stands on the other place's round says on which head

> **Filed 2027-01-01 under PROTOCOL §16** (O3) by a091-successor-2, on a finding of landing place 2 in the first round with two stages.

## Goal

A round that begins on the head of the other place, before that one is merged, reaches its second stage.

## Why

`plan-state` compares the changed files with `main`. In such a round the files of the other place are among them, and they are outside the touches of its tasks, so the check is red. The old gate ran the suites all the same. Since T-P6-832 a red check of the first stage holds back the second one, so the early start gains nothing. To give the other tasks as well is no way out: a task belongs to one place, and the gate refuses that.

## Plan

1. The round is told the commit that it stands on. It has to be below the head, and the head of a round that the other place has running or has judged; otherwise the gate refuses.
2. The comparison with the touches then counts the commits above it. All other checks judge the whole difference to `main`, as now.
3. The merge takes no such word: it compares with `main`. A green `plan-state` that was judged above a commit counts at the merge only when `main` holds exactly that commit.

## Acceptance

- [ ] A round on the other place's head reaches its second stage
- [ ] Red: a file outside the touches above that commit; a commit that no round has as its head
- [ ] After a merge that moved the other commits, `plan-state` is asked again


## Handoff log
