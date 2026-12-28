---
id: T-P6-437
title: "gate.mjs --merge refuses as soon as main has gained code, and a person rebases and starts the gate again: it rebases by itself, judges the merged tree again and merges"
phase: P6
lane: process
status: done
owner: obj-O3-375
claimed_at: 2026-12-27T21:43Z
size: S
priority: normal
depends_on: [T-P6-418, T-P6-433]
human_gate: null
touches:
  - "scripts/gate.mjs"
  - "tests/gate.test.ts"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/lib/gate-rebase.mjs"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: ["commit 422ae3a1a", "commit 5926bedea", "commit 18477be6c", "commit cf9d6455e"]
ccr: null
---

# T-P6-437 — The gate follows main

> **Filed 2026-12-27T21:43Z under PROTOCOL §16** by obj-O3-375, on the coordinator's order.

## Goal
A reviewed branch lands without a person between two gates, and what lands was judged as it lands.

## Why
Every landing of code makes each other branch rebase by hand and start its gate again. The gate repeats only the checks the difference can affect, and inside a suite only the test files whose inputs changed (T-P6-375), so the second gate is mostly short; the wait for somebody to start it is not.

## Read first
- `scripts/gate.mjs` (`merge`, `refuseBehind`, `requireGreen`), PROTOCOL §9.2 rule 3.

## Instructions
1. When main has gained code, `--merge` rebases the branch, runs the gate on the merged tree and goes on. Nothing is judged by a guess about which side can affect what: every check whose paths changed since it was green runs, on the tree that lands.
2. It stops, with the branch as it was, when the rebase has a conflict. It stops, and says why, when a check is red, or when both sides changed the lockfile, a setting or a file no rule knows.
3. The lock of main is held for the fast-forward and the trackers only.
4. A branch that was not green before its rebase is not merged: the first gate stays a step of the reviewer.

## Acceptance criteria
- [x] Rows in repositories of their own: main gains code that breaks nothing, that breaks the branch, that conflicts; main moves during the second gate; both sides change a setting
- [x] Hand mutants of each refusal
- [x] The cost of a second gate for merges since 2026-12-24, by the checks that become old
- [x] `pnpm check` exits 0: deferred to the sentinel (PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T21:50Z — obj-O3-375 — claimed → review
- **Did:** when main has gained code, `gate.mjs --merge` asks first that the branch is green as it stands, rebases, and starts the `gate.mjs` of the rebased tree, which judges that tree and merges it. It runs what an ordinary gate would run after a rebase by hand, so nothing is judged less than before. Main may move again meanwhile: five rounds, then it gives up. The lock is held for the fast-forward and the trackers.
- **It stops** with the branch as it was: a conflict, new packages to install, a file no rule knows changed on both sides, a branch that was not green. Red on the merged tree: exit code 1, the branch is rebased, main untouched. A stress part that still reads the worktree ends before the rebase.
- **The cost, replayed over 161 pairs of landings since 2026-12-24** (each branch with the one before it as what main gained):
  - By the seconds in the table of checks, 922 of 1,139 are asked for again at the median. The quick checks run every time.
  - The suites reuse each test file whose inputs are the same. Of 10,545 s of run time in the 922 records of that evening, 3,637 s at the median are in files that read something from both sides (3,075 at the first quartile, 6,295 at the third). Most of it comes from `packages/translate/src/expr.ts`, `model-run.ts` and `stmt.ts`, which most tests of translate and cli read. Those have to run; a gate runs the part of them its table asks for.
  - Neither of the two stops for files would have come up in the 161 pairs. How many rebases had a conflict was not counted.
- **What this gives and what not:** nobody has to notice that main moved and start the gate again. The second gate itself is not cheap, and with landings a median of 15 minutes apart several branches that wait make each other run again. One gate for several branches together would save that; it is not part of this task.
- **Tests:** `tests/gate.test.ts`, 68 green, 11 of them new; two old rows that wanted the refusal are gone and one now expects the merge. Eight hand mutants, all killed. The whole check was not run, and no real branch was merged with it yet.
- **Base:** c6bc79976 (T-P6-418), because it uses `main-lock.mjs`.

### 2026-12-27T21:56Z — obj-O3-375 — a generated file that both sides changed (condition of the coordinator)
- **Did:** `GENERATED` in `scripts/lib/gate-rules.mjs` names what a command of the repository writes and the check that makes it again. When both sides changed such a file without a conflict and that check is not one of the change, or the table has none, the merge stops, with the branch as it was. None: `.reports/`, but for the generality census, `qadi.json` and the DRT mutation report.
- **Rows:** merged when the check runs; stopped when the check exists and is not asked for, and when there is none; not stopped when one side alone changed the file; every glob of the class of PROTOCOL §8 has a check in the table.
- **Not seen:** a generated file that nobody put on the list. A row holds the list against `REGENERATED` of check-plan; the other entries I found by reading the scripts that write.

### 2026-12-27T22:44Z — obj-O3-375 — repair after the review by a23725fad9c9aea9e: a rebase lost a reviewed change
- **Was wrong:** `git rebase` skips a commit whose patch is on main, also when main took it back since, and flattens a merge commit. The gate said MERGED without the change. It also ended a rebase that a person had begun, and after a SIGKILL of the command its child went on to merge.
- **Did:** `scripts/lib/gate-rebase.mjs`. The list of commits to apply is written by the gate, not by git. After the rebase each commit must have its counterpart in the same order, with the same author, date, message and change, and the files must be those that `git merge-tree` gives for the two sides. Otherwise the branch goes back to where it was and the message names the commit or the files.
- **Left out, by name:** a commit that main holds with the same author, date, message and change. That is the stacked branch whose base landed. A commit that main took back is still part of the merge, so the files differ and the gate stops; taken back and applied again passes. A commit that main holds in another form, or under another message, stops the gate.
- **Refused before anything moves:** a merge commit in the branch, a rebase or merge that is not finished, no branch checked out, a conflict.
- **After a SIGKILL** no child merges: each round names the first command, by process and start time, and the last step looks under the lock whether it lives.
- **Settings of a user:** only `rebase.missingCommitsCheck` reaches a rebase with a list of its own; it is set. The row has autosquash, updateRefs, autostash and rerere switched on as well.
- **Counted on the branches of this evening:** of the 70 commits of `tsl/T-P6-416-review` main holds 28 in the same form and two in another one (297ee8477 and 6d84717a2, both `.plan/OBJECTIVES.md`). That branch still needs a rebase by hand.
- **Not done here:** the same proof for a branch that somebody rebased by hand after its approval. Nothing records the approved head today; a slice of its own.
- **Tests:** `tests/gate.test.ts`, 99 rows. 98 of them were green in one run together; the last one, a rebase that somebody begins while the checks run, came after it and is green alone. 20 hand mutants on this repair, 19 killed. The one alive takes `--reapply-cherry-picks` away, which changes nothing while the list is the gate's own; it stays as a second guard. The whole check was not run.

### 2026-12-27T23:02Z — obj-O3-375 — an earlier landing that was taken back (finding of a23725fad9c9aea9e, rule of the coordinator)
- **Was wrong:** a landing that main takes back lies before the merge base when the branch goes on from it. No rebase and no merge brings it again, and the gate said MERGED without it. A person who rebases by hand loses it the same way.
- **Did:** `goneLandings` in `scripts/lib/gate-rebase.mjs`. Before every merge, each earlier landing of the task on main is put onto the files that would land. What is still there changes nothing. A change means that a part was put back to what it was, and the gate stops and names the landing and the files. Where both touched the same lines nobody can tell, and it stops too. It does not read "This reverts commit", so a revert by hand or in part is seen, and so is a branch that was rebased by hand.
- **`--without <commit>`** names a landing that is right as it is. Who uses it has looked at the files that the message names, and the handoff says so and why.
- **What it costs, replayed over main since 2026-12-20:** 262 tasks landed code, five of them landed a second time. The gate would have stopped all five: T-P6-135 and T-P6-402 for lines that were put back, three for lines that changed again.
- **Not seen:** a commit whose subject does not begin with the task, and changes under `.plan/`, `.tasks/` and `.reports/`.
- **PROTOCOL §9.2:** rule 5 says that a reopened task starts a new branch from main and applies its reverted commits again; rule 3 names the stop.
- **Also:** the message about an unfinished rebase comes before the task is read, so `--merge` without `--task` gives it too.
- **Tests:** the 50 rows of `tests/gate.test.ts` about rebasing and landing are green; the whole file (108 rows) was not run in one go since the change, the machine is kept free for the joint gate. Nine hand mutants, all killed. `tests/check-plan.test.ts` before and after the text of PROTOCOL: the same single red row, "loads both roots", for the missing task file of T-P6-433.

### 2026-12-28T00:40Z · a091-successor · review → done
- **review: approved, a091-successor** (a23725fad9c9aea9e), the code at cdb594997, the landing at 4c3cdb28d. `git range-diff` read: the code of `scripts/` is the same, four commits differ in the task file and in the lines of `tests/gate.test.ts` where T-P6-433 has a row too.
- **Attacked with scripts of my own, in repositories of their own, in three rounds.** Lost at 582be7810: the content of a merge commit, and a pick that main had reverted; a person's own rebase was ended; a child merged after `kill -9` of its parent. Lost at 4c5e1b22c: a landing that main reverted, under the same commit. At cdb594997: a revert, one line taken back by hand and a pick under another commit are refused; a landing beside it, a landing applied again and `--without` are merged. In every kill and race main, the branch, the lock and the objects of git stayed whole.
- **Two limits I accept**: a landing whose subject does not begin with the task is not seen, and another landing that adds lines beside those of an earlier one stops the gate without need. The handoff names the first; `--without` answers the second.
- **Not run by me**: the hand mutants of the author, and a merge of a real branch that main has overtaken with code.
