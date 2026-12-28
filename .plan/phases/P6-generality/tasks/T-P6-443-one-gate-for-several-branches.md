---
id: T-P6-443
title: "Finished branches land one behind the other, and each landing makes the gates of the others run again: one gate judges several approved branches together and lands them together"
phase: P6
lane: process
status: done
owner: obj-O3-375
claimed_at: 2026-12-27T22:07Z
size: M
priority: normal
depends_on: [T-P6-437]
human_gate: null
touches:
  - "scripts/gate-together.mjs"
  - "scripts/gate.mjs"
  - "scripts/lib/gate-paths.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "tests/gate-together.test.ts"
  - "tests/gate-together-made.test.ts"
  - "tests/gate.test.ts"
  - "tests/support/gate-world.ts"
  - "vitest.config.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-443 — One gate for several finished branches

> **Filed 2026-12-27T22:07Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
Branches that are finished at the same time cost one gate, not one each and again for every landing before them.

## Why
Replayed over 161 pairs of landings since 2026-12-24, 922 of 1,139 seconds of the table of checks are asked for again at the median when the other branch lands first (T-P6-437).

## Read first
- `scripts/gate.mjs`, `scripts/lib/gate-rules.mjs`, `scripts/lib/gate-rebase.mjs`, PROTOCOL §9.1 and §9.2, the handoff of T-P6-437.

## Instructions
1. Only branches whose tasks are `done`, stacked in an order that is printed, critical-path first. One judgement on the joined tree, over all their files.
2. Red: the branch at fault is named by the check and its inputs first, and only otherwise by halving. It is taken out and the rest is judged again; its reviewer is told. A red one holds the others for one round at most.
3. main receives exactly the tree that was judged. Each task keeps its own commits, next to each other, and can be reverted alone. Each rebase has the proof of T-P6-437.
4. A repair of a wrong result on main lands alone and at once when it is ready first.
5. PROTOCOL §9.2 says what changes for a reviewer.
6. (Amended 2026-12-28, on the coordinator's order, after five branches were stacked by hand and a golden that had moved cost one round.) The files that commands write are made again on the joined tree before it is judged. A line of them that no task explains stops the landing, and a branch whose own files do not have the lines goes out with them, unless a person says that they have been read.

## Acceptance criteria
- [x] Rows in repositories of their own for 1 to 4 and 6; hand mutants
- [x] The replay of the same 161 pairs: seconds asked for and time to land, before and after
- [x] `tests/check-plan.test.ts` before and after the text of PROTOCOL
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T00:55Z · obj-O3-375 · claimed → review
- **Did:** `scripts/gate-together.mjs` stacks finished branches in a worktree of its own, makes the generated files again behind each (`MAKERS` in `gate-rules.mjs`), judges the joined tree once with `gate.mjs`, takes a red branch out and lands the rest with `gate.mjs --merge`. `gate.mjs` got `--only <check> --asked-by <commit> --front first|whole` for the search; what both ask of git is in `scripts/lib/gate-paths.mjs`. The world of the tests moved from `gate.test.ts` to `tests/support/gate-world.ts`.
- **After the first review** (obj-O3-rev-409, six red rows, and the coordinator's decisions):
  1. `--moved` approves the lines with their place. The sum is of the whole files before and after, so a person reads them again when anything else in the file has changed. More than 20 lines are all in a file that the message names.
  2. A branch goes out when it holds commits of a task that is not given, by the name at the beginning of the subject. A commit that does not name its task there is taken for the branch's own.
  3. The touches are asked for each branch alone, for what the branch itself brings.
  4. Packages that main changed stop the command, at the start and while it judges: a person installs, and it is judged again.
  5. The search runs the commands that were red, for the front suite the same part.
  6. Nobody goes out for one red run: the tree of all is asked again, and so is the smaller tree that names the branch. At the end the check is asked on main, or on that branch alone, and two branches that are wrong only together are called that. A check that is red in the gate and green alone twice on one tree stops the command.
  7. Ended by a signal, the exit code is 128 and the signal.
- **Tests:** 25 rows in `gate-together.test.ts` and 23 in `gate-together-made.test.ts`. Hand mutants: 36 before the review and 23 of the new parts, all killed but one, which only asks the same tree once more.
- **Replay** of neighbouring landings since 2026-12-24, all taken as green, medians, processor seconds asked for and time to land; the seconds of the commands that make files again are partly estimates: 2 branches 2,682 → 1,679 s and 1,320 → 1,107 s (21 of 197 groups land later); 3 branches 4,565 → 1,934 s and 1,959 → 1,255 s; 5 branches 8,378 → 2,497 s and 3,067 → 1,651 s. A red check now costs one run more than before the review.
- **Flake repaired:** the row "a gate that is ended ends its checks" was red once at a load of 80, green three times alone. The child it looks for wrote its line after half a second, also when the gate had not been ended yet; now it waits for the end of a hold. The mutant that ends the check and not its child is still killed.
- **PROTOCOL:** §9.2, "Several finished branches: one gate".
- **After the second look:** the landing is printed before anything else is asked, and a question that cannot be asked afterwards is said at its branch, exit code 1. When main gains a commit of a branch during the merge itself, no ranges are printed. What halving found is said as it was asked: red with this one, green on the tree that ends with that one.
- **Known limits:** a commit of another task whose subject does not begin with that task is taken for the branch's own; the touches usually catch it. When the table of the gate misses a row, a branch between two that were asked can be the cause, and the one above it goes out first.
- **Open:** not yet tried on real branches. Branches that add to the same long list conflict and the later one goes out: T-P6-453 takes the largest of these lists.

### 2026-12-28T01:12Z · obj-O3-rev-409 · review → done
- Did: two rounds of review. The first asked for changes, with six red rows; the second read 822d0e261 and found one defect: after a landing, a question that could not be asked ended the command with "REFUSED" and exit code 3, without the way back and without who went out. The row for it is red on 822d0e261 and green on a35c9367a.
- Acceptance: `vitest run tests/gate-together-made.test.ts tests/gate-together.test.ts` on a35c9367a: exit 0, 50 passed.
- Not run by the reviewer: the hand mutants of the author, and the replay of the landings. Not tried on real branches yet, so the first use should be with two branches and without `--merge` first.
- Regenerated artifacts: unchanged.
- Flakes: none seen.
- Open: the two known limits above.
- Next: `scripts/gate-together.mjs --merge` may be used from now on.
