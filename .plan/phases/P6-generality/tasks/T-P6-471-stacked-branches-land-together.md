---
id: T-P6-471
title: "One gate for several branches takes a branch that stands on another of them for a conflict as soon as main has moved, and then judges the rest for an hour"
phase: P6
lane: process
status: done
owner: obj-O3-375
claimed_at: 2026-12-28T05:16Z
size: S
priority: critical-path
depends_on: [T-P6-443]
human_gate: null
touches:
  - "scripts/gate-together.mjs"
  - "scripts/lib/gate-rebase.mjs"
  - "tests/gate-together.test.ts"
  - "tests/gate-together-made.test.ts"
  - "tests/gate-together-stacked.test.ts"
  - "tests/support/gate-world.ts"
  - "vitest.config.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-471 — Branches that stand on each other land together

> **Filed 2026-12-28T05:16Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order; found by a1633c41cdf09db76 in the first real use.

## Goal
`scripts/gate-together.mjs` lands branches that stand on each other, whatever main has gained, and never spends a gate on a part of what was asked for unless told to.

## Why
T-P6-454, T-P6-429 on it and T-P6-439 on that were given on 2026-12-28. Main had moved. The tool rebased T-P6-454 and then merged T-P6-429, which still stood on the old copy, from the old main: 14 files in a false conflict (`git merge-tree --write-tree 2460cbbc2 a9098a243`; none with `--merge-base=1a0904e61`). T-P6-429 and T-P6-439 went out, and one gate of 56 minutes and 215 minutes of processor time judged T-P6-454 alone. Main gets a plan commit every few minutes.

## Read first
- `layer` and `stack` in `scripts/gate-together.mjs`, `rebaseOnto` in `scripts/lib/gate-rebase.mjs`, PROTOCOL §9.2.

## Instructions
1. A branch of the list that stands on another of the list is moved with its own commits only, from the old tip of the lower one to its new one. Each commit has its counterpart with the same change, otherwise it is refused.
2. When a branch goes out before anything has run, the command says so with the reason and stops. An option lets it go on with the others.
3. It holds as well when main moves while the branches are judged, and they are stacked again.

## Acceptance criteria
- [x] Rows: a stack of three with a plan commit on main, given in the wrong order; main moves during the judgement; a branch that stands on one that is not given; a real conflict; the option
- [x] Hand mutants of the changed lines are killed
- [x] The three real branches stack without a conflict
- [x] `tests/check-plan.test.ts` before and after the text of PROTOCOL
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T05:36Z · obj-O3-375 · claimed → review
- **Did:** `rebaseOnto(root, main, lower)`: with the old tip of the branch below, only the commits after it move, and the merge that proves the result begins there. `gate-together.mjs` gives it for a branch that stands on another of the list. It is never guessed from what main holds: a commit that main took back could then be left out unseen. The proof is the one of T-P6-437 (each commit has its counterpart with the same author, date, message and change, and the files are those of the merge), not a call of `git range-diff`.
- A branch that goes out before anything has run stops the command: every one with its reason, exit code 3, nothing run, nothing landed. `--go-on` judges the others. Once checks have run, a branch that goes out does not stop the others, as before.
- A branch in conflict that holds commits of another task is told so. So is one that stands on another state of a branch that is given.
- **The real case:** T-P6-454, 429 and 439 on main adc74f046: without the old tip 429 and 439 are in conflict, with it all three stack, and `git range-diff` shows all 12 commits of the two as equal.
- **Tests:** 7 new rows in `gate-together.test.ts`. Rows of the old default, in both files, now say `--go-on`, with the same expectations; the row about lines that a person reads expects the stop. Hand mutants: 11, all killed, 3 of them only after rows were added; a twelfth changed nothing, and that change of the code was taken back.
- **Known limit, from reading:** `scripts/gate.mjs` alone still sees a conflict when a branch stands on one that has landed after a rebase and both changed the same lines. A person rebases it then.

### 2026-12-28T05:40Z · obj-O3-rev-409 · review → done
- **review: approved**, the code at 98b1e2a92. The old tip of the branch below is read once, at the start, so it is the right one too when all are stacked a second time; where the branch below is not among the layers, the merge base is taken as before.
- **The real case, run again by the reviewer** through the committed `rebaseOnto` in a clone: T-P6-454, 429 and 439 on adc74f046 stack with 9, 6 and 6 commits, and outside the plan the files are those of the reviewed heads, but for one line that main had gained. Without the old tip, 429 is in conflict.
- **Seven histories that the rows do not have:** main took back its copy of a commit of the lower branch, or of the upper one: refused, with the file and the commit; main has a copy of a commit of the lower branch: left out once, and the upper one stacks; the upper branch does again what the lower one took back: kept; two real conflicts: refused.
- The proof of T-P6-437 is enough: it compares each commit and the whole tree, which `git range-diff` does not.
- The rows that now say `--go-on` expect what they did before. I did not run the test files or the mutants again; the gate runs the files.
