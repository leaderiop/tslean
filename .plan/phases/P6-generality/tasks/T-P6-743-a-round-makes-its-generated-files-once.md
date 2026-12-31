---
id: T-P6-743
title: "A round makes its generated files once, on the joined tree"
phase: P6
lane: process
status: dropped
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
  - ".plan/PROTOCOL.md"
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

**2026-12-31, a091-successor-2: the answers, and the coordinator's decision. This takes the place of the scope above.**

Main holds two commits "made again" of a shared landing (T-P6-614; T-P6-314 with T-P6-632), and the 66 logs of the landing places that are left show the same two cases. Nearly always the branch has brought the right files itself.

Who needs the files of a lower tree, from `scripts/gate-together.mjs`:
- Not the merge, not the trackers (no row of `MAKERS` writes them), not `foreign` (it asks before the generators run), and not the rebase of the next branch.
- `--moved` and the commit behind a branch need them, but only when something has moved.
- The search for the branch at fault needs them: a lower tree with an old file is red for that alone.
- The revert of one task can leave old files today as well.

**Decided (coordinator, 2026-12-31):** each generator runs once, on the top tree. Only when something moves, fails or is red does the command go layer by layer, as it does now. Accepted price: a commit in the middle of a round may hold an older generated file than its code, when a branch above it brings the right one. The top of the round is what is judged and pushed. PROTOCOL §9.2 gets this with the reason.

Conditions:
1. The log says which layers were not checked by themselves. The lines "git revert" for one task say that the generators must run after it.
2. The search begins only after the layers were made. One row: the lower branch has the old file, the upper one brings the right one, and a check is red for another reason; the right branch is named.
3. Measured on the second start of a real round, against 239 to 80 s and 204 to 50 s.

**2026-12-31, obj-O3: dropped, for the number.** The coordinator let it land only with 60 s or more saved in one real round that has T-P6-718. That round was T-P6-759, 707, 727 and 627 at landing place 2 (started 05:52:43 CET, merged as 2353d9578 less than two minutes later). This task would have saved 0 s there: `verify` ran once for the four branches, and the four other generators that the log names were not run ("it moved nothing when all that it reads was the same"). T-P6-718 took the repeated work away. By hand the generators had run once before on the joined tree (`record-tsir` 148.5 s); this task would not have changed that.

The code is on the branch `tsl/T-P6-743-on-main` (a5a2b157f), not reviewed, for the case that a round makes the same files again and again.
