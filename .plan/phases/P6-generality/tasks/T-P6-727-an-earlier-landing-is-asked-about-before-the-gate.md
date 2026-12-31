---
id: T-P6-727
title: "Whether an earlier landing is still whole is asked before the gate runs, and what the round itself takes away stands apart from what main has lost"
phase: P6
lane: process
status: done
owner: obj-O7-rev-421
claimed_at: 2026-12-30T22:35Z
size: S
priority: critical-path
depends_on: [T-P6-723]
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "scripts/gate-together.mjs"
  - "scripts/lib/gate-rebase.mjs"
  - "tests/gate-landed-before.test.ts"
  - "tests/gate-merge.test.ts"
  - "tests/gate-together.test.ts"
  - "tests/support/gate-world.ts"
  - ".plan/PROTOCOL.md"
  - ".plan/LANDED-BEFORE.md"
  - ".plan/README.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-727 — An earlier landing is asked about before the gate runs

> **Filed 2026-12-30T20:04Z under PROTOCOL §16** (O7) on the coordinator's order. obj-O7-rev-421 takes it after T-P6-723.

## Goal
No green gate is refused at the merge for a question that git could have answered before it, and the answer shows at once what the round itself takes away.

## Why
On 2026-12-30 the gate of landing place 1 was green at 21:02:33 after 15 minutes, and the merge was refused at 21:02:39: "landed before, and what would land now does not have all of it", for T-P6-444 (b013168df), T-P6-703 (a8f763bcc) and T-P6-701 (0f7959f19). The end of `/home/yopu/Project/Perso/tsl-landing-1/.tmp/together-204756.log` has the list.

- `scripts/gate.mjs` asks in `merge` only (`requireLandings`), so after every check. `scripts/gate-together.mjs` asks in `placeNow`, when it puts the branches on top of each other, before their checks.
- The list has 55 lines that name a file, for 26 files. Six of them name "this branch". The others name commits that are on main already. The two kinds stand mixed.

## Read first
- `goneLandings` and `changedSince` in `scripts/lib/gate-rebase.mjs`; `requireLandings` and `judge` in `scripts/gate.mjs`; `tests/gate-landed-before.test.ts`.

## What the guard was made for (T-P6-437)
A loss that is on main already. Somebody takes a landing back there; the branch that goes on from it lies after the merge base, so no rebase brings the landing again, and the follow-up lands without it. So "it is gone on main" is not by itself a reason to ask nothing. Rows that stand for it today:
- main took the landing back by `git revert`, or by hand among other changes;
- another task's rebase lost the landing. The comment of the row says that nothing tells this from a change that was meant.

## Scope
1. `gate.mjs` asks before the first check, also when it only judges. A refusal there names the `--without` that answers it, as now.
2. At the merge it asks again only when main or the tree has changed since, and only about what is new. An answer counts for the landing, the files and the commits that it was given for, not for later ones.
3. The output has two parts: first what this round takes away, then what main has lost already, with the commit.
4. What main has lost already raises no question only where git can prove that nothing was lost by mistake. Where it cannot, the gate asks (fail closed).

## Decided (2026-12-30T20:04Z, coordinator)
A loss on main stays a question, also when a later landed task changed the lines: it fails closed, is asked at the start, and stands apart from what the round itself takes away. Letting it through by the name of the commit would let the loss of T-P6-437 through.

So that nobody answers it by habit:
5. An answer is written down once, with its reason, for the earlier landing and the later change that touched it. It is not asked again until one of the two changes. Both landing places read the same answers.
6. An answer without a reason does not count. The gate never writes one by itself. An answer that cannot be read counts as none.

## Acceptance criteria
- [x] First, before the change: rows for a real loss (a revert on main, a loss by hand, a rebase of another task that lost it, a loss in the round itself) are refused, and they still are after it.
- [x] A row: the question comes before any check has run.
- [x] A row: main loses the landing while the checks run; the merge is refused.
- [x] A row: an answer that was given at the start is not asked for again at the merge, and does not cover a loss that came later.
- [x] Rows: a written answer with its reason is not asked for again, also by the next round; it is asked for again when a further change touches the landing, or when the landing is another; without a reason, or unreadable, it does not count.
- [x] A row: a written answer about main does not cover what the round itself takes away.
- [x] A row: what the round takes away stands first, apart from what main had lost.
- [x] The case of 2026-12-30, replayed in a worktree of its own without its checks: the time until the answer, and how many lines are left in each part.

### 2026-12-30T22:35Z · obj-O7-rev-421 · todo → in-progress
- Written on top of T-P6-723, branch tsl/T-P6-727. The written answers get a file of their own, .plan/LANDED-BEFORE.md.

## Handoff log

### 2026-12-31T02:29Z · obj-O7-rev-421 · in-progress → review
- **What it does:** `landingQuestion` in `scripts/lib/gate-rebase.mjs` asks for each earlier landing what is not whole, and puts each loss under the commit of main that made it, or under the round itself. `gate.mjs` asks before its first check and again at the merge; `gate-together.mjs` asks when it puts a branch in place, and its gate asks for all of them together before the checks.
- **Answers:** what the round takes away is answered with `--without <landing>:<sum>`; the sum is made of all lines that are lost, so more of them is another sum. What main has lost is answered with a line in `.plan/LANDED-BEFORE.md` on main: landing, later commit, reason. The old form, `--without <landing>` alone, is refused as a usage error, since it covered what came later too.
- **Fewer questions (point 4 of the scope):** a file that is only in conflict raises none when git shows that every line of the landing is in it. A file without lines, or one that a merge would change back, still does.
- **The case of 2026-12-30, replayed** (d038954d3 on cbc272633): the answer takes about 10 s at a load of about 90. The round takes away 17 lines of the output in three landings, answered with three sums. Main had lost what 24 pairs of landing and commit name, in 131 lines; without point 4 there were 151 pairs, 126 of them for `vitest.config.ts`, where nothing was lost.
- **The new rows on the old gate:** 23 of 46 red. On the new gate all 46 are green.
- **Checks on c7ae66dc1** (on T-P6-723, 115ba417e): types; gate 30, gate-main-moved 30, gate-table 57, gate-again 4, gate-stages 6, gate-merge 31, gate-landed-before 46 and gate-together 40 tests, all green; check-gate-readers; static-steps, source-readers, guards, source-rows, documents, test-lists.

### 2026-12-31T03:56Z · obj-O1-rev-430 · review → done (head 834c2565c)
**Did.** Read the whole change and its repair (a file name that git takes for a pattern). Approved.
**Acceptance.** All eight rows are met. Whole suites: in the gate. `pnpm check` is not claimed.
**Tree.** 834c2565c on main 9ef2e7cc4. Against 8543843af all three commits are "="; outside `.plan` and `.tasks` only two lines of `spec/CHANGES.md` differ, which are main's own.
**Probes.** Random histories of git in temporary folders, 2 runs of 250 with the seeds 11 and 977, on 8543843af: 321 losses, 320 asked about. The one without a question gives the same files as a history without a loss, so nothing could tell it. No loss was put under the wrong part. One question in 139 was needless. No mistake was made on purpose in the scripts that end processes.
**Commands.** On 834c2565c: the static steps, passed. On 8543843af: `tests/gate-landed-before.test.ts`, 47 of 47.
**By the author, not repeated by me.** On 8543843af, all exit 0: types; the 24 affected test files, 1358 tests; the gate parts static-steps, source-readers, guards, source-rows, documents, test-lists and gate-readers; `check-gate-readers.mjs`, 1238 of 1238 test files have a record that counts. On 834c2565c only check-plan.
**Not run by me.** The affected test files on the rebased head; whole suites.
**Limits.** Now and then a needless question comes, as above. An answer is one more line to write for a landing whose lines were changed for good reason.
**Recordings, regenerated artifacts, flakes, baseline-only.** None.
**Valid for.** This head, and a rebase whose range-diff shows only "=".
