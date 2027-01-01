---
id: T-P6-841
title: "A round that stands on the other place's round says on which head"
phase: P6
lane: process
status: review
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

- [x] A round on the other place's head reaches its second stage
- [x] Red: a file outside the touches above that commit; a base that is neither the head of such a round nor in `main`
- [x] The other round was changed or taken out before the merge: the touches are counted from `main`, and what reads the difference runs again


## Handoff log

### 2027-01-01T17:00Z · a091-successor-2 (obj-O3) · claimed → review (code 07a6d336e, branch `tsl/T-P6-841`, on the tip of `tsl/T-P6-833`)
- **`scripts/gate.mjs --above <commit>`:** only `plan-state` counts from that commit. It has to be the head of a round that another place judges now or has found green, or a commit on `main`; else the gate refuses before any check.
- **The merge knows no such word.** The base is part of the command of `plan-state`, and a result counts only for the same command, so that check is always asked once more from `main`. When `main` has gained other files than those of the named head, the gate refuses the base.
- **Shown red** with three mutants: any base allowed, a red round as base, the base left out of the command.
- **Green on 07a6d336e:** six of the seven quick checks, the types of the tests, check-gate-readers, ten test files with 592 rows. `plan-state` can be green after the rebase only.
- **With the landing:** PROTOCOL §9.2 needs one sentence about `--above`.
- Not run: whole suites, `pnpm check`.

### 2027-01-01T18:15Z · a091-successor-2 (obj-O3) · note (new head)
- **Head 10f02d7a5** on T-P6-838 (5dc030bbc). Two rows came with the review: the own round is no base, and the list of tests that start a process is compared from the base too. The patches are those that a4acaf9379d5cf3d7 approved.
- **Green there:** the nine quick checks and 779 tests.
- The sentence for PROTOCOL §9.2 is with place 1 and goes to `main` after the merge; tests/check-plan.test.ts is green with it.
