---
id: T-P6-841
title: "A round that stands on the other place's round says on which head"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2027-01-01T16:48Z
size: S
priority: critical-path
depends_on: [T-P6-832, T-P6-833]
human_gate: null
touches:
  - "scripts/check-plan.mjs"
  - "scripts/gate.mjs"
  - "scripts/lib/gate-places.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/gate-words.mjs"
  - "scripts/plan-checks.mjs"
  - "tests/check-plan.test.ts"
  - "tests/ci-scope.test.ts"
  - "tests/gate-stages.test.ts"
  - "tests/support/gate-world.ts"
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

1. The round is told the commit that it stands on. It has to be below the head, and either the head of a round that is under judgement or green at another place, or an ancestor of `main`. Any other base is red, so that nobody hides files by naming one (coordinator).
2. The comparison with the touches then counts the commits above it. All other checks judge the whole difference to `main`, as now.
3. The merge takes no such word: it compares with `main`. The base has to be in `main` with exactly that code. If the other round was changed or taken out, the touches are counted from `main` again, and what reads the difference runs again (coordinator).

## Acceptance

- [ ] A round on the other place's head reaches its second stage
- [ ] Red: a file outside the touches above that commit; a base that is neither the head of such a round nor in `main`
- [ ] The other round was changed or taken out before the merge: the touches are counted from `main`, and what reads the difference runs again


## Handoff log
