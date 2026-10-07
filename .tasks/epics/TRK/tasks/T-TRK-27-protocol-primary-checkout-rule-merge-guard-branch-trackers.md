---
id: T-TRK-27
title: "PROTOCOL §11 rule 9 allows the §5 plan commits, the §9 merge snippet guards a failed ff-only merge, and a branch-side tracker edit is a reviewer bounce"
phase: TRK
lane: process
status: done
owner: impl-T-TRK-27
claimed_at: 2026-10-07T15:28Z
size: S
priority: normal
depends_on: [T-TRK-12]
human_gate: null
touches:
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T27]
fulfils: []
relates: [T-TRK-10, T-TRK-12, T-TRK-20]
---

# T-TRK-27 — Three PROTOCOL text gaps found by the T-TRK-12 review

> **Filed 2026-10-07 under PROTOCOL §6.5 / §10** from the T-TRK-12 reviewer handoff ("Open" items (a), (b), (c), `.tasks/epics/TRK/tasks/T-TRK-12-federated-tracker-snippets.md`, merged on `main` @ e7ba17e1). **Checked first:** `rg -n "Never edit a file in the primary|ff-only|branch-side|never on task branches" .plan/PROTOCOL.md .tasks` finds no open task that already covers any of the three; T-TRK-12 deliberately left them (rewording a rule is a §10 finding, per its Pitfalls). **V8 order:** `.plan/PROTOCOL.md` is also touched by open T-TRK-10 (shim citations at §6/§14) and T-TRK-20 (§7, §9, §14 text). Neither section range overlaps this task's lines (§9 merge snippet and §9 step 2, §11 rule 9, one clause of §7), but V8 is by file. This task has no open prerequisite and is small, so it lands FIRST: the same commit that files it adds `T-TRK-27` to the `depends_on` of T-TRK-10 (T-TRK-20 already depends on T-TRK-10, so it is ordered after this task transitively, like T-TRK-17's edge). T-TRK-12 (done) is kept in `depends_on` so the edge is explicit.

## Goal
PROTOCOL says exactly what the repo already does: which edits the primary checkout may take, what a failed merge does to the lock, and where the tracker commit lives; and a reviewer has a command that catches a branch-side tracker edit.

## Why
1. **§11 rule 9 contradicts §5, §6.5 and §9.** Rule 9 reads "Never edit a file in the primary checkout except the claim commit. All task-file, handoff and status edits happen in the task's worktree." But §5 says the lock "protects every other mutation of `main`: merges, status flips, TRACKER regeneration", §6.5 files new tasks as a plan commit on `main` from the primary checkout, §9 merges and regenerates both trackers there, and §5 releases stale claims there. The repo history does all of these (`plan(file): ...`, `plan(release): ...`, `<id>: regenerate both trackers (done)`). A literal reader of rule 9 cannot file, merge or release a stale claim.
2. **The §9 merge snippet has no guard for a failed `git merge --ff-only`.** If `main` moved after the reviewer's last rebase, `git merge --ff-only` fails, and the snippet carries on: `--write` regenerates trackers for an unchanged `main`, `git commit -- <trackers>` is a no-op or commits trackers for the wrong tree, and the lock stays held until the agent notices. The claim snippet (§5) already guards its precondition with `|| { rm -f .git/tsl-main.lock/owner; rmdir .git/tsl-main.lock; ...; exit 1; }`.
3. **Practice and text disagree on where the tracker commit lives.** Earlier reviews (T-OUT-10 and others) committed both trackers on the task branch as the reviewer's last commit ("review handoff, status done, trackers") and fast-forwarded. The new §9 text (T-TRK-12) puts the tracker commit on `main` after the merge, which is the only form consistent with §5 ("edited only on `main` ... never on task branches") and with `--check-trackers` being run on the merge result (§9 step 5 note, §14). The text is canonical; nothing makes a reviewer check that the branch does not carry tracker edits. A branch-side tracker edit makes the next rebase of any other branch conflict on `.plan/TRACKER.md` / `.tasks/TRACKER.md`, and `check-plan` cannot catch it (its tracker staleness rule is advisory on a branch by design, §5 and check-step 10).

## Findings addressed
- T27 (new): all three gaps.

## Decision
- D-01 and PROTOCOL §5 as already written: trackers change only on `main`, in plan commits under the lock. This task changes wording and one reviewer check, not the protocol.
- **Canonical form (stated in the text, not re-decided):** the tracker commit is made on `main`, after the merge, inside the §9 merge snippet. A tracker change on a task branch is a defect and a reviewer bounce. Merges done before T-TRK-12 that carried a branch-side tracker commit are history and are not to be imitated.
- **No mechanical gate.** A `check-plan` rule for "this branch changed a tracker" needs a merge-base and a branch-versus-main decision that check-step 10 deliberately does not make (advisory on a branch, §5). The harm is a rebase conflict in a generated file, which the reviewer's step 5 rebase already exposes. A reviewer command is the lightest correct catch; a gate would be a new task with its own DoD row.

## Read first
- `.plan/PROTOCOL.md` §5 (the lock, "Every plan commit on `main` regenerates both trackers"), §6 step 5, §7 ("no files changed outside `touches`"), §9 steps 2 and 3 and the merge snippet, §11 rules 8 and 9.
- T-TRK-12's handoff log ("Open" in the implementer's and the reviewer's entries).
- `git log --oneline -30 -- .plan/TRACKER.md .tasks/TRACKER.md` to see both forms in history.

## Deliverables
All in `.plan/PROTOCOL.md`; no other file.
1. **§11 rule 9** replaced by: "Never edit a file in the primary checkout except in a plan commit under the §5 lock (claim, filing, merge tracker regeneration, stale-claim release). Task-file, handoff and status edits for your own task happen in its worktree."
2. **§9 merge snippet:** the `git merge --ff-only` line gains the guard, in the style of the §5 claim snippet, so a failed merge releases the lock this agent created and exits before `--write`:
   `git merge --ff-only tsl/<task-id>-<slug> || { rm -f .git/tsl-main.lock/owner; rmdir .git/tsl-main.lock; echo "ff-only failed: rebase onto main and redo the §9 step 5 checks"; exit 1; }`
   The existing trailing comment about `fulfils` pairs is kept. One sentence after the snippet states that `main` moving after the full run is the usual cause and that the reviewer follows the "If `main` moved" rule of step 3.
3. **§9 step 2 (reviewer), first item:** add, after "checks §7", the command and rule: `git diff --name-only main...<branch> -- .plan/TRACKER.md .tasks/TRACKER.md` must print nothing; a tracker edit on the branch is a bounce (restore with `git checkout main -- .plan/TRACKER.md .tasks/TRACKER.md`, commit, and let the merge snippet regenerate them on `main`). **§9 step 3 "Approved":** one clause says the tracker commit is made on `main` after the merge, never on the branch, so a reviewer does not add "trackers" to the last branch commit.
4. **§7 DoD bullet "no files changed outside `touches`":** append "the two TRACKER files never count as `touches`: they do not change on a branch (§5)", so an implementer does not regenerate them to make the stat clean.

## Interface
Documentation only.

## Instructions
1. Re-read §5, §6.5, §9, §11 on `main` at claim time (T-TRK-10 and T-TRK-20 are not merged yet, so the line numbers in this file may differ; locate by text).
2. Make the four edits above. Keep every other sentence of §5 to §14 byte-identical (`git diff main -- .plan/PROTOCOL.md` shows only these hunks).
3. Run the guard once against a scratch clone to prove the lock is released on a failed ff-only: in a `mktemp -d` scratch repo with a branch that is not a descendant of `main`, run the snippet's first four lines (lock, owner, `git switch main`, guarded merge) and show exit 1 and `.git/tsl-main.lock` absent. Cite it in the handoff.
4. Run the reviewer command of deliverable 3 against a throwaway branch that edits `.tasks/TRACKER.md` (non-empty output) and against a clean branch (empty output).

## Tests replaced (deleted / moved)
- None. `tests/check-plan.test.ts` asserts PROTOCOL §8 names the exported lists; it does not assert §9 or §11 text. Keep it passing.

## Acceptance criteria
- [x] §11 rule 9 names the §5 plan commits — `grep -n 'Never edit a file in the primary checkout except in a plan commit under the §5 lock' .plan/PROTOCOL.md` shows one line in §11, and `grep -c 'except the claim commit' .plan/PROTOCOL.md` prints 0
- [x] the §9 merge snippet guards a failed fast-forward — `grep -n 'git merge --ff-only tsl/<task-id>-<slug> ||' .plan/PROTOCOL.md` shows one line, and it contains `rmdir .git/tsl-main.lock` and `exit 1`
- [x] the guard releases the lock in a scratch repo (step 3): exit 1, `.git/tsl-main.lock` absent, cited in the handoff
- [x] §9 step 2 carries the reviewer command — `grep -n 'git diff --name-only main...<branch> -- .plan/TRACKER.md .tasks/TRACKER.md' .plan/PROTOCOL.md` shows it in §9; step 4 outputs cited (empty on a clean branch, non-empty on a tracker-editing branch)
- [x] §9 step 3 and §7 state the tracker commit is on `main` after the merge and that trackers are not branch `touches` — `grep -n 'never on the branch\|do not change on a branch' .plan/PROTOCOL.md` shows each
- [x] only those hunks changed — `git diff main -- .plan/PROTOCOL.md | grep -c '^@@'` is at most 5; `git diff --stat main...HEAD` lists `.plan/PROTOCOL.md` and the task file only
- [x] `pnpm vitest run tests/check-plan.test.ts` exit 0; `node scripts/check-plan.mjs` exit 0

## Pitfalls
- T-TRK-10 and T-TRK-20 also edit `.plan/PROTOCOL.md`. T-TRK-10 depends on this task (the filing commit added the edge), and T-TRK-20 is after T-TRK-10. If a rebase conflicts in §9, keep both sides' sentences.
- Do not change the §5 claim snippet or the §9 squash note ("after `git merge --squash` use `git add ...`"); the guard applies to the ff-only line only, and a squash merge keeps its own line.
- Do not turn the reviewer check into a `check-plan` rule here (Decision); if a reviewer later finds the check is skipped, file a separate gate task.
- `exit 1` in the guard follows the §5 claim snippet: the snippet is run from a script or a one-shot shell, not pasted into a long-lived interactive shell.

## Out of scope
- Any `scripts/` or `tests/` change; the §5 claim snippet; the §9 R4 duty; rewording any other §11 rule.
- Moving history: earlier merges that carried branch-side tracker commits are not rewritten.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-07T17:35Z · impl-T-TRK-27 · claimed → review
- Did: `.plan/PROTOCOL.md` only (text; no heading or anchor moved; §5 claim snippet, §9 squash note, every other §11 rule untouched). §11 rule 9 reworded to the §5 plan commits. §9 merge snippet: the `git merge --ff-only` line carries the `|| { rm -f .git/tsl-main.lock/owner; rmdir .git/tsl-main.lock; echo "ff-only failed: ..."; exit 1; }` guard (trailing `fulfils` comment kept), and one sentence after the snippet names `main` moving after the full run as the usual cause and points to the "If `main` moved" rule. §9 step 2.1: the reviewer command and the bounce rule. §9 step 3 Approved: the tracker commit is made on `main` after the merge, never on the branch. §7 "no files changed outside `touches`": the two TRACKER files never count as `touches`.
- Acceptance:
  - `grep -n 'Never edit a file in the primary checkout except in a plan commit under the §5 lock' .plan/PROTOCOL.md` -> one line (230, §11); `grep -c 'except the claim commit' .plan/PROTOCOL.md` -> 0
  - `grep -n 'git merge --ff-only tsl/<task-id>-<slug> ||' .plan/PROTOCOL.md` -> one line (201); it contains `rmdir .git/tsl-main.lock` and `exit 1` (grep -c of both on that line = 1)
  - scratch repo (`mktemp -d` under TMPDIR, deleted after; `main` and a non-descendant branch `tsl/x-y`), the snippet's four lines run with `bash -c`: `git merge --ff-only` fatal "Not possible to fast-forward", guard message printed, snippet exit 1, `ls .git/tsl-main.lock` -> "No such file or directory" (lock released)
  - reviewer command in the same scratch repo: clean branch -> empty output; branch whose last commit edits `.tasks/TRACKER.md` -> prints `.tasks/TRACKER.md`
  - `grep -n 'git diff --name-only main...<branch> -- .plan/TRACKER.md .tasks/TRACKER.md' .plan/PROTOCOL.md` -> one line (186, §9); `grep -n 'never on the branch\|do not change on a branch' .plan/PROTOCOL.md` -> lines 146 (§7) and 194 (§9)
  - `git diff main -- .plan/PROTOCOL.md | grep -c '^@@'` -> 4 (<= 5); `git diff --stat main...HEAD` lists `.plan/PROTOCOL.md` and this task file only
  - `pnpm vitest run tests/check-plan.test.ts` -> exit 0 (97 passed); `node scripts/check-plan.mjs` -> exit 0 (458 tasks valid)
  - cheap gate: `node scripts/check-front-hygiene.mjs` -> exit 0; `pnpm typecheck:packages` -> exit 0; no generator input touched, so no `--check` form is relevant
  - `node scripts/check-plan.mjs --check-trackers` on the merge result -> NOT run here (trackers are stale on a branch by design, §5); the reviewer runs it after the merge snippet
- Tree: `16c13bde1a88bab44b4010858ca8c439c942db11`; base fd0dd42c (the claim commit on main, which already regenerated both trackers and passed `--check-trackers` exit 0)
- Baseline-only: no full `pnpm check` (diff touches only .plan/PROTOCOL.md and a task file; §7 does not require it); cheap gate only
- Probes: doc mutations. M1 revert rule 9 to "except the claim commit": the `grep -c` acceptance reports 1 (killed). M2 drop `exit 1` from the guard: the scratch run would continue to `--write` and the `grep` containing-`exit 1` check fails (killed by the grep). M3 drop the `rmdir` from the guard: the scratch run leaves `.git/tsl-main.lock` present (killed by the proof; the same command without the `rm -f/rmdir` was reasoned, not re-run). M4 reviewer command run against a tracker-editing branch prints a path (killed: the check detects the defect). No mutation survivors for text that is exercised by a grep or the scratch run; the two prose sentences (post-snippet sentence, §7 clause) are covered only by the `never on the branch` / `do not change on a branch` greps.
- Regenerated artifacts: unchanged (no generator input touched; trackers untouched on the branch)
- Flakes: none; load average 48 at the gate run (vitest, check-plan, hygiene, typecheck all exit 0)
- Evidence: commit of this entry on tsl/T-TRK-27-protocol-primary-checkout-rule
- Deviations: (1) the task says "§6.5"; PROTOCOL has no such heading, nothing edited there. (2) the first `git diff -U0` hunk count is 6 but the acceptance form (default context) is 4, within the limit. (3) the post-snippet sentence also explains that the guard stops `--write` from running on an unchanged `main` (small addition to the required wording).
- Open: none
- Next: reviewer: rebase onto main, run the §9 merge snippet from the primary checkout (the new guarded form), `node scripts/check-plan.mjs --check-trackers` must exit 0 on the merge result. T-TRK-10 (which depends on this task) edits the same file at other lines; on a conflict in §9 keep both sides' sentences.

### 2026-10-07T15:50Z · rev-T-TRK-27 · review → done
- Did: independent review of bbc1fbdd (base fd0dd42c; `main` had not moved, `git merge-base --is-ancestor main <branch>` true, so no rebase). Corrected the implementer's `Tree:` field (`git rev-parse bbc1fbdd^{tree}` is `16c13bde1a88bab44b4010858ca8c439c942db11`, the implementer had written `d3f90ca2...`); set `status: done`. No PROTOCOL edit by the reviewer.
- Acceptance (all re-run from the branch worktree): rule 9 grep one line (230), `except the claim commit` count 0; rule 9 text byte-matches the suggested wording (`grep -c` of the full sentence = 1) and the diff shows no other §11 rule touched; guard line grep one line (201), `grep -cF` of the exact guard line = 1; reviewer command grep one line (186); `never on the branch|do not change on a branch` lines 146 and 194; `git diff main -- .plan/PROTOCOL.md | grep -c '^@@'` 4; `git diff --stat main...HEAD` lists PROTOCOL.md and this task file only; `pnpm vitest run tests/check-plan.test.ts` exit 0 (97 passed); `node scripts/check-plan.mjs` exit 0 (458 valid, advisory stale-tracker warning on the branch by design); `node scripts/check-front-hygiene.mjs` exit 0; `pnpm typecheck:packages` exit 0; load average 35 at the run.
- Tree: see implementer entry (branch tree before this entry); base fd0dd42c
- Baseline-only: yes (PROTOCOL-only diff; cheap gate, no generator input touched)
- Probes: snippet extracted verbatim from the branch's PROTOCOL text (placeholders substituted) and run in scratch repos (stub `scripts/check-plan.mjs`): (a) ff-only succeeds, bash and zsh script mode: `--write` ran, tracker commit made, `--check-trackers` ran, lock present during both steps (owner file), absent at the end; (b) ff-only fails (diverged `main`), bash and zsh: git fatal, guard message printed, exit 1, `.git/tsl-main.lock` absent, `--write` not run; (c) another agent's lock held: the snippet blocks in the `until mkdir` loop and leaves the foreign lock and owner intact (the guard is only reachable after this snippet's own `mkdir` succeeded, so it can only release its own lock); (d) mutations on the snippet: drop `rmdir` (lock PRESENT, killed by the proof), drop `rm -f owner` (lock PRESENT, killed), drop both (PRESENT, killed), drop `exit 1` (`--write` ran, killed), drop the whole guard (`--write` ran on the unchanged `main`, killed). Reviewer command: clean branch prints nothing; a branch with a `.tasks/TRACKER.md` edit prints `.tasks/TRACKER.md`; after `git checkout main -- <both>` and a commit it prints nothing.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this commit on tsl/T-TRK-27-protocol-primary-checkout-rule
- Deviations: (1) §6.5 absent: accepted (nothing to edit). (2) post-snippet sentence has an extra clause on `--write` and an unchanged `main`: accepted, accurate, covered by the required wording. (3) wrong `Tree:` field: fixed here. (4) the implementer's M3 ("same command without rm/rmdir was reasoned, not re-run") is now run by the reviewer (above).
- Open: gaps for a filer, none blocking this task: (G1) the §9 snippet (and the §5 claim snippet) does not guard `git switch main`: if the primary checkout is on another branch with a conflicting dirty file, `git switch main` fails, the snippet carries on, `--ff-only` reports "Already up to date" (merging the branch into itself), `--write` runs and the tracker commit lands on the checked-out task branch, with the lock released only by the final line. Reproduced in a scratch repo. Fix: `git switch main || { rm -f ...owner; rmdir ...; exit 1; }`. (G2) the snippets carry trailing `# ...` comments (some with backticks) that break when pasted into an interactive zsh without `interactive_comments`: the guard line becomes a `parse error near #` (so the ff-only does not run), and the commented `git commit` line executes the backticked text. Reproduced with `zsh -f -i`; the user's zsh does not set `interactive_comments`. Fine from a script or `bash -c`/`zsh -c`. Fix: state in §5/§9 that the snippets are run as a script (the existing `exit 1` pitfall already implies it), or move comments to their own lines. (G3) `exit 1` closes a pasted interactive shell (known, task Pitfalls).
- Next: merge snippet from the primary checkout; `node scripts/check-plan.mjs --check-trackers` must exit 0 on the result (result in the reviewer's report).
