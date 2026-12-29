---
id: T-P6-620
title: "A landing pays its gate once: more than half of the gates' processor time repeats a check that the same agent had run within six hours"
phase: P6
lane: process
status: done
owner: obj-O3-375
claimed_at: 2026-12-29T11:28Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "scripts/lib/gate-rules.mjs"
  - "tests/gate.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-620 — A landing pays its gate once: more than half of the gates' processor time repeats a check that the same agent had run within six hours

> **Filed 2026-12-29T11:23Z under PROTOCOL §16** (O3) by obj-O3-375, from the measurement of T-P6-378 (`.plan/reports/P6-speed-measure.md`): the largest remaining cause of a missed row of D-33's target.

## Goal
The processor time that the gates spend on checks run again for the same landing falls by half. What lands is still a tree that its gate has judged.

## Why
27 December 12:00 to 29 December 12:00, read from the agents' transcripts: 2,308 checks of gates, 734,150 processor seconds, twice as much as the checks of main. 1,551 of them were the same check by the same agent within six hours: 421,009 s, 57 % of the gates and about 38 % of all test time around a merge. 77 % of that came after a green run, with a rebase and an edit (or a commit) between the two. Of these runs 64 of 1,163 were red (5.5 %), so they are not useless, and none may simply go away.

## Instructions
1. **First the reason, no code.** For at least 30 such pairs: which test files ran in the second run, and whether their inputs were changed by the branch itself, by what main had gained, or by both. The records hold this (`whyNoRecord`). The numbers above only say what lay between.
2. For the red ones: would the check of main have been the first to see it, or did the edit of the agent cause it?
3. Then the repair with the largest share. Candidates: a rebase that is not yet the landing runs no suite; several branches share one gate; a review that changes only the task file asks for nothing.
4. If the reason is mostly the branch's own edits, the time is honest work: end the task with its numbers.

## Acceptance criteria
- [x] The table of instruction 1, and the share of each reason — in elapsed seconds, since the records hold no processor time; see the entry of 29 December
- [x] No tree lands that its gate has not judged; a row holds it (falls away: no repair, instruction 4)
- [x] The same two days' measure after the repair, beside the numbers above (falls away: no repair, instruction 4)
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T11:28Z · obj-O3-375 · todo → claimed, on the coordinator's order
- **The rule for any repair:** no red may be lost. After a rebase a check is left out only where the record shows that nothing it reads has changed, the same rule as in the check of main.
- **The test set:** the 64 repeats that were red after a green run, with a rebase and an edit between the two. Each of them must still run under the new rule.
- **Added:** PROTOCOL says that an agent claims a task when it starts to work on it, not in advance.
- First instruction 1, the reasons; no code before them. Branch `tsl/T-P6-620`.

### 2026-12-29T11:30Z · obj-O3-375 · the reasons: the repeats are honest work; no code (instruction 4)
**The rule that was asked for is there already.** A suite of a gate runs a test file only when something that the file reads has changed (T-P6-375). So I asked why the files ran again all the same.

From the records of single test files, 29 December 01:23 to about 12:30, 16 worktrees without that of the check of main: 11,059 green runs, 159,114 s of elapsed time. Again in the same worktree within six hours: 67,683 s. The inputs of each file were compared between its two runs.

| What had changed of what the file reads | Share | Runs |
|---|---|---|
| Only files that the branch itself changed (for a gate of several branches: one of them) | 56.2 % | 2,039 |
| Only files that main had gained | 20.8 % | 934 |
| Both | 14.8 % | 718 |
| No committed file | 7.8 % | 404 |
| The scripts of the recorder, or not known | 0.4 % | 22 |

- **92 % had to run by that rule.** The 7.8 % are 5,288 s, 3 % of all these runs. Somewhat more than half of them were tests that could have no key, first of all those behind the wall; T-P6-594 gave them keys, and it is on main. The others, about 2,400 s, had a key. Why each of them ran again was not looked at; the forced runs, and the work on the recorder itself, are in there.
- **The red repeats:** 64 after a green run with a rebase and an edit, and 17 more after a red one. Nothing changes in the rule, so each of them runs as before.
- **Not taken: end a gate at its first red check.** Of the gates' processor time since 27 December 17:30, 13 % at most went into checks that ended green after a red one in the same round and ran again later. How much of that had not begun when the red one ended is not known; 0.6 % is sure. Those 104 rounds showed 31 further red checks, which would be seen a round later. That costs an author more time than it saves.
- **Correction of the reason for this task:** "57 % repeats a check" is right as a count of checks. It is not waste, and it was no reason to expect half of it back. What makes the repeats cheaper is fewer and shorter files behind each change: T-P6-614, 517 and 580.
- **What this does not show:** the time before 29 December 01:23, whose records are gone, and the checks of the gate that are no test files. Those run by the paths in the table of `gate-rules.mjs`.
- **PROTOCOL §5:** a task is claimed when the work on it starts, not in advance.
- The scripts are drafts in `~/.local/state/tslean-drafts/T-P6-620/`.
- Criteria 2 and 3 fall away with the repair: nothing of the gate has changed.

### 2026-12-29T11:39Z · obj-O3-375 · the corrections of the review
- **"92 % had to run by that rule" is too strong.** The rule asked for it, but for about 5 to 6 % of the repeats by too wide a list. The ten test files with `reads: TOOLS` in `scripts/lib/declared-inputs.mjs` count all of `scripts/`. They ran again for 4,108 s; in 3,359 s of that nothing had changed that their imports or the commands they start can reach (the reviewer's reading of imports, not a run). `drt-mutation-key.test.ts` copies all of `scripts/lib` and adds a few hundred seconds. A narrower list is a small change, and the spoiled view of T-P6-409 turns red when it leaves something out. The coordinator decides where it goes.
- **The red repeats by seconds:** 64 of 1,163 runs are 5.5 %, but 10 % of the time (31,919 of 320,528 s), since most of these runs are cheap checks. After a red run 31 % of the repeats were red again.
- **"For the same landing" is not shown.** 57 % is for the same agent and check. For the same worktree and check it is 35 %.
- **About 12 % of the repeated seconds of the gates** are checks that are no test files. Nobody has looked at them.

### 2026-12-29T11:40Z · a091-successor · review → done (f169bb450)
- **Did:** ran the count again: the same four groups. Traced 36 repeats, twelve each of branch, main and both, chosen by chance and weighted by their time, each under 75 s: in 33 the test really opens a changed file; the other three have a list written by hand. Of the group without a committed file, 3,043 s of about 5,500 had no key the first time. For all repeats: 0.1 % of the time had only changes of comments or types.
- **Too wide:** the ten lists named above, by a reading of imports. The author narrows them in a task of its own.
- **Not looked at:** the checks of the gate that are no test files; the time before 29 December 01:23.
- **Commands:** `npx vitest run tests/check-plan.test.ts` on ce13030ce, which has the change of PROTOCOL: 269 of 269. The gate (the merge runs it) and `pnpm check` (sentinel, §9.2) were not run.
- **Valid for:** this head, and a move of it where range-diff shows only "=".
