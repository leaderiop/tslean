---
id: T-P6-743
title: "A round makes its generated files once, on the joined tree"
phase: P6
lane: process
status: claimed
owner: obj-O3
claimed_at: 2026-12-30T22:24Z
size: S
priority: normal
depends_on: [T-P6-718]
human_gate: null
touches:
  - "scripts/gate-together.mjs"
  - "tests/gate-together.test.ts"
  - "tests/gate-together-made.test.ts"
  - "tests/support/gate-world.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-743 — A round makes its generated files once, on the joined tree

> **Filed 2026-12-30 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order.

## Goal
The generators of a shared landing run once, on the tree that is judged, and for a lower tree only when somebody asks about that tree.

## Why
The gate judges the top tree alone. `layer` in `scripts/gate-together.mjs` still asks each generator behind each branch. The second start of round 3 (2026-12-30, 23:11:26) spent 567 s so before its first check: `record-tsir --all` on three layers (77, 81 and 81 s), `verify` on four (53, 44, 58 and 49 s), the rest 124 s. Five test files had changed.

**Expected for that start (a calculation):** recordings 239 to 80 s, `verify` 204 to 50 s.

## To find out first: who needs the files of a lower tree
- the merge, which brings each task as commits of its own, and `git revert` of one task afterwards
- the trackers
- the search for the branch at fault (`blame`, `explainOne`), which judges lower trees
- the check of the `touches` of each branch (`foreign`)
- `--moved <task>:<sum>`: a person reads the lines that moved, and today they stand beside the task that moved them
- the rebase of the next branch, which has its own copy of a generated file: with other files below it, other conflicts

What is found stands here before the code is written. If something on main needs them, they stay, and this task says so.

## Scope, if nothing does
1. The branches are stacked without their generators. Then each generator that one of them asks for runs on the top tree, in a commit of the round.
2. The search makes the files of a lower tree when it asks a check that compares or reads them, before that check runs.
3. When lines move that a person has to read, the command still says which branch moved them, and makes the lower trees for that alone.

## The price, to be stated plainly
A commit in the middle of a round then stands on main with older generated files than its code. To say, with a look at each: who would notice (`git bisect`, a branch that starts from such a commit, the revert of one task), and whether that is acceptable. The coordinator decides on it before the review.

## Acceptance
- [ ] The answers to the list above are in the log, each from the code
- [ ] Rows: each generator runs once for a round of three branches that all ask for it; the search makes the files of the lower tree it asks about and names the right branch; lines that a person has to read name their branch; a generator that fails on the top tree names the branch at fault or stops the command
- [ ] The price is in PROTOCOL §9.2, with the coordinator's decision
- [ ] The clock of the generators on one real round, before and after. Less than half of the calculated gain: it does not land
- [ ] `pnpm check` exits 0
