---
id: T-TRK-12
title: "Update claim/merge snippets for federated trackers (PROTOCOL §5/§9 and .tasks/README.md)"
phase: TRK
lane: process
status: done
owner: claude-impl-TRK12
claimed_at: 2026-10-07T15:17Z
size: S
priority: normal
depends_on: [T-TRK-17, T-BLT-09, T-TRK-11]
human_gate: null
touches:
  - ".plan/PROTOCOL.md"
  - ".tasks/README.md"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T13]
fulfils: []
relates: [T-TRK-01, T-TRK-10, T-TRK-11]
---

# T-TRK-12 — Update claim/merge snippets for federated trackers

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-TRK-01 review (`[claude-filer13]`). T-TRK-01 (`done`) is not edited.
>
> **Extended 2026-10-05 `[claude-filer15]`** from the T-TRK-11 review (gaps G1 and G2 and an acceptance-wording note; items 8 and 9 below, deliverables 3 and 4, and the last two acceptance criteria). T-TRK-11 (`done`) is not edited. Open tasks checked first: T-TRK-09 and T-TRK-10 do not cover these (T-TRK-10 edits PROTOCOL only for the shim citations, and already depends on this task); no other open task touches the PROTOCOL passages.
>
> **Verified first (`git show 710d223e`, `rg`):** T-TRK-01 already moved the PROTOCOL §5 claim snippet (lines 94 to 95: `node scripts/check-plan.mjs --write`, commit `.plan/TRACKER.md .tasks/TRACKER.md`), the `.tasks/README.md` "Working a task" claim snippet, the §8 generated-views table, and added §15. What is still wrong or missing is listed below; this task does only that residue. No open task other than T-BLT-09 (PROTOCOL.md) and the relatives above touches either file.

## Goal
Every command an agent copies from PROTOCOL or the `.tasks` README for a claim, a status flip, a merge, a plan-filing commit or a stale-claim reclaim regenerates and commits **both** trackers with the one command `node scripts/check-plan.mjs --write`, and states which gate checks them.

## Why (the residue, each verified at filing)
1. **§9 step 3 "Approved"** (line 180) says only "regenerate TRACKER": no command, and not "both trackers". A reviewer following it literally can regenerate one tracker or none, then the `--check-trackers` gate on `main` goes red.
2. **§9 "Fulfilled `.plan` tasks"** says "both trackers regenerated in the merge commit" without the command or the paths; align it.
3. **§6.5 / §6 step 5** (line 122) says "add it to TRACKER": a filing plan commit must run `--write` and commit both trackers by explicit path; say so, and give the filing commit shape `plan(tasks): ... [<your-id>]`.
4. **§5** mentions the stale-claim reclaim: check that its commands (if any) name the federated command; a reclaim of a `.tasks` task needs `.tasks/TRACKER.md` too.
5. **`.tasks/README.md` "Working a task"** has a claim snippet but no status-flip / merge / filing snippet; add the short merge-time form (`--write`, commit both trackers, `--check-trackers` must exit 0) so a `.tasks` agent never needs to reverse-map PROTOCOL.
6. **Gate wording.** Line 20 and the §8 table say the gate is "check-step 10 (`--check-trackers` on `main`)". That is only true after T-TRK-11; keep the wording, but state the override `TSL_CHECK_TRACKERS=1|0` and that a branch is advisory, matching T-TRK-11's final behaviour (read its merged diff, do not guess).
8. **G1: detached-worktree check of `main`.** Step 10 picks the strict form from the branch name (T-TRK-11). A sentinel or reviewer that checks `main` HEAD from a **detached** worktree (for example `../tsl-sentinel`, `git rev-parse --abbrev-ref HEAD` prints `HEAD`) gets the advisory form, so a stale tracker passes there. Nothing in PROTOCOL says to export `TSL_CHECK_TRACKERS=1`.
9. **G2: every plan commit on `main` regenerates both trackers.** §5 (claim), §9 (merge) name `--write`, but a filer's plan-only commit (a new task, a status note, a finding) that skips `node scripts/check-plan.mjs --write` leaves `main` stale, and the next `pnpm check` on `main` fails (this happened: commit a3675030 existed only to regenerate trackers). Item 3 covers the filing step; the rule must also be stated once, generally.
7. Lines 129 and 244 and README line 79 still describe `node .tasks/tracker.mjs` as a surviving shim. **Leave them**: T-TRK-10 deletes the shim and rewrites those lines. Do not touch them here (V8 order: T-TRK-10 depends on this task).

## Findings addressed
- **T13** (new, `.tasks/FINDINGS.md`): the PROTOCOL §9 merge step, the §6.5 filing step and the `.tasks` README lack the federated tracker command; an agent can regenerate or commit only one tracker.

## Decision
- **D-01** (federation) and PROTOCOL §15; text only, no behaviour change.

## Read first
- `.plan/PROTOCOL.md` §2, §5, §6.5 (and the step list around line 122), §8, §9, §11 rules 8 to 9, §15; `.tasks/README.md` "Working a task" and "Tracking"; `git show 710d223e -- .plan/PROTOCOL.md .tasks/README.md` (what T-TRK-01 already changed); the merged diff of T-TRK-11.

## Deliverables
1. Edits to exactly the PROTOCOL.md and `.tasks/README.md` passages above; no unrelated rewording, no change to the numbering or anchors other documents cite (`rg -n "PROTOCOL.md#|PROTOCOL §" .tasks .plan spec scripts` for anchors you might move: none may move).
2. The new text must be copy-pasteable and consistent with the real behaviour: execute every snippet's command sequence once in a scratch clone (`git clone` of the repo into the scratchpad dir, `--write`, commit both trackers by path, `--check-trackers` exits 0) and record the exit codes.

3. **G1 text.** In PROTOCOL §14 or §15 (one sentence plus the command) and in the sentinel instructions of §9 step 5 (the interim rule; any later sentinel text): a full check of `main` HEAD from a detached worktree must run with `TSL_CHECK_TRACKERS=1` exported (`TSL_CHECK_TRACKERS=1 pnpm check`, or the same for check-step 10 alone), because a detached HEAD gets the advisory form. State that `=1` forces the strict form and `=0` the advisory one, matching the merged T-TRK-11.
4. **G2 text.** In PROTOCOL §5, §6.5 and §8 (the views table or the paragraph after it): every plan commit on `main` (claim, filing, merge, status change, stale-claim reclaim) runs `node scripts/check-plan.mjs --write` and commits **both** `.plan/TRACKER.md` and `.tasks/TRACKER.md` by explicit path, and `node scripts/check-plan.mjs --check-trackers` must exit 0 afterwards; a plan commit that skips it makes the next `pnpm check` on `main` fail. Include the §6.5 "file a discovered gap" steps (new task file, finding row, epic README, `T-<EPIC>-EXIT` `depends_on`, `--write`, commit by path with the `plan(tasks): ... [<your-id>]` shape), in the same wording as the `.tasks/README.md` filing snippet.

## Acceptance criteria
- [x] `rg -n "regenerate TRACKER|regenerate the tracker|add it to TRACKER" .plan/PROTOCOL.md .tasks/README.md` finds no unqualified instruction: each one names `node scripts/check-plan.mjs --write` and both tracker paths (or says "both trackers" next to the command).
- [x] `.tasks/README.md` has a merge/status-commit snippet; every snippet in PROTOCOL §5/§9 and the README passes the scratch-clone dry run, exit codes recorded.
- [x] `git diff main --stat` lists only `.plan/PROTOCOL.md`, `.tasks/README.md` and the task file; `git diff` shows no change to lines 129, 244 (README 79) beyond renumbering-free context.
- [x] `rg -n "TSL_CHECK_TRACKERS=1" .plan/PROTOCOL.md` finds the detached-worktree instruction in §14 or §15 and in the §9 sentinel text (G1).
- [x] PROTOCOL §5, §6.5 and §8 each say that every plan commit on `main` runs `--write` and commits both trackers; the §6.5 filing steps are complete and copy-pasteable (G2); the scratch-clone dry run covers a filing commit.
- [x] **Acceptance wording note.** T-TRK-11's criterion "the reviewer runs step 10 on the rebased branch with `TSL_CHECK_TRACKERS=1`" can only exit 0 **after** the merge, because trackers are stale by design on a branch (PROTOCOL §5 forbids editing them there). The PROTOCOL/README text must therefore tell a reviewer to run the strict form on the merge result (after `--write`), not on the branch before it; say so in one line next to the `TSL_CHECK_TRACKERS=1` instruction.
- [x] `node scripts/check-plan.mjs --check-trackers` exits 0 on the merge commit. (reviewer, after the merge snippet; exit 0 recorded in the review entry)
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **No behaviour claims beyond what T-TRK-11 merged.** If T-TRK-11 changed the override name, use the merged name.
- Do not edit another in-flight task's file or the shim citations (T-TRK-10 owns them).
- PROTOCOL edits are process-document edits, not spec/ text: no CCR. If any change would alter a rule rather than a command (for example who may regenerate a tracker), stop and file a PROTOCOL §10 finding.

## Out of scope
- Deleting the shim and its citations (T-TRK-10). Any code (T-TRK-11).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-07T17:30Z · claude-impl-TRK12 · claimed → review
- Did: `.plan/PROTOCOL.md` and `.tasks/README.md` only (text, no behaviour change; no heading or anchor moved; lines 129 and 244 and README 79, the shim citations, untouched). §2: the gate wording (check-step 10 strict only when the branch is exactly `main`, advisory on any other branch and on a detached HEAD, `TSL_CHECK_TRACKERS=1|0` overrides, read from the merged `scripts/lib/plan-lint-trackers.mjs`). §5: `--check-trackers` line in the claim snippet, the general rule bullet (every plan commit on `main` runs `--write` and commits both trackers by path), the stale-claim reclaim commit shape. §6 step 5: the filing snippet (`git add` of the new file, `--write`, `plan(tasks): ... [<your-id>]` commit of both trackers, `--check-trackers`). §8: gate cells of the two tracker rows plus a paragraph stating the rule. §9: Approved step names `--write` and both tracker paths, a merge snippet, the fulfils paragraph aligned, G1 text with the "run the strict form on the merge result, not on the branch" line in the sentinel interim rule. §14: detached-worktree bullet (G1). `.tasks/README.md`: claim snippet gains `--check-trackers`; new merge, filing and stale-reclaim snippets; the Tracking bullets state the branch-advisory behaviour and the override.
- Acceptance:
  - `rg -n "regenerate TRACKER|regenerate the tracker|add it to TRACKER" .plan/PROTOCOL.md .tasks/README.md` -> exit 1 (no match)
  - `rg -n "TSL_CHECK_TRACKERS=1" .plan/PROTOCOL.md` -> exit 0, lines 20 (gate), 171-172 (table cells use `1\|0`), 210 (§9 sentinel), 255 (§14)
  - scratch-clone dry run (`scratchpad/dryrun.sh`, clone of main with deps, task fixture made claimable; the clone and its worktree are outside the repo): claim snippet `--write` exit 0, commit exit 0, `--check-trackers` exit 0; branch `check-plan` exit 0, branch `--check-trackers` exit 1 (stale by design), branch step 10 default exit 0 and with `TSL_CHECK_TRACKERS=1` exit 1; merge snippet `merge --ff-only` exit 0, `--check-trackers` before `--write` exit 1, `--write` exit 0, tracker commit exit 0, `--check-trackers` exit 0; filing snippet (new task file, FINDINGS row, epic README row, `T-TRK-EXIT` `depends_on`) `--write` exit 0, `git add` exit 0, commit exit 0, `--check-trackers` exit 0; stale-reclaim snippet `--write` exit 0, commit exit 0, `--check-trackers` exit 0
  - `git diff main --stat` -> `.plan/PROTOCOL.md`, `.tasks/README.md`, this task file only; `git diff main -U0` has no `tracker.mjs` line
  - `node scripts/check-plan.mjs` -> exit 0 (457 tasks valid); `node scripts/check-front-hygiene.mjs` -> exit 0; `pnpm typecheck:packages` -> exit 0; `pnpm vitest run tests/check-plan.test.ts` -> exit 0
  - `node scripts/check-plan.mjs --check-trackers` on the merge result -> NOT run here: trackers are stale on a branch by design (§5); the reviewer runs it after the merge snippet (merge-snippet dry run above: exit 0)
- Tree: `08d65c2ae9b75f168eabe9fec97bc413596ab69c` (commit 309fdd6b, base b51ee6a8 = the claim commit on main)
- Baseline-only: no full `pnpm check` (diff touches neither scripts/**, vitest.config.*, package.json, lockfile, lakefile, lean-toolchain nor schema.ts, so §7 does not require it); cheap gate only
- Probes: doc mutations. M1 reintroduce an unqualified "regenerate TRACKER" in §9: the acceptance `rg` finds it (killed). M3 drop the `git add <new task file>` line: the first dry run of the filing snippet without it failed (`git commit -- <new file>`: "pathspec did not match", exit 1), which is why the line exists (killed by the dry run). M2 replace one `TSL_CHECK_TRACKERS=1` instruction in the §9 sentinel line: survivor of the plain `rg -c` count, because the same line also carries `TSL_CHECK_TRACKERS=1 pnpm check`; the criterion is checked by line position instead (210 is in §9, 255 in §14)
- Regenerated artifacts: unchanged (no generator input touched; trackers untouched on the branch)
- Flakes: none; load average 13.19 at the gate run
- Evidence: scratchpad `dryrun.sh` output quoted above; commit 309fdd6b
- Deviations: (1) the task says "§6.5" but PROTOCOL has no such heading; the filing step is §6 step 5, edited in place with no renumbering. (2) the filing snippet adds `git add <new task file>` (not in the task text): required by the dry run, `git commit -- <path>` rejects an untracked file. (3) the G2 filing steps are the same in PROTOCOL and the README but not word-for-word (PROTOCOL has one code block with comments, the README has prose plus a block). (4) in the throwaway scratch clone I ran `git reset --hard HEAD~4` once to rewind a failed fixture; the clone was deleted and recreated, nothing in the repo or ../qadi was touched
- Open: PROTOCOL §11 rule 9 literally allows primary-checkout edits only for "the claim commit", while §5 (lock covers merges, status flips, tracker regeneration) and the repo history (`plan(tasks): file ...`, `... regenerate both trackers (done)`) show filing and merge tracker commits on main; the new text follows the history and the lock rule and changes no rule, but a PROTOCOL §10 finding to reword rule 9 may be worth filing (a separate filer files it). T-TRK-10 still owns the shim citations at PROTOCOL lines 129, 244 and README 79
- Next: reviewer: rebase, run `node scripts/check-plan.mjs --write` in the merge snippet, commit both trackers, `node scripts/check-plan.mjs --check-trackers` must exit 0; no full check required by the diff paths. T-TRK-10 may now claim once its other dependencies are done.

### 2026-10-07T17:35Z · claude-rev-TRK12 · review → done
- Did: independent review. Read `scripts/lib/plan-lint-trackers.mjs`, `plan-lint-run.mjs`, `check-steps/10-plan-lint.mjs`: every gate claim in the new text matches (strict iff branch is exactly `main`; detached HEAD prints `HEAD` and is advisory; `TSL_CHECK_TRACKERS=1` strict, `=0` advisory, any other value including empty or `2` falls back to the branch rule). One text defect fixed in the review commit: the merge snippet's squash parenthetical ("a squash merge puts these two paths in its one commit instead") was wrong, because `git commit -- <paths>` after `git merge --squash` commits only the two trackers and leaves the squashed changes staged (reproduced); it now says `git add` both trackers and a plain `git commit`, reproduced exit 0 with one commit holding the squashed files and both trackers.
- Acceptance (all re-run on the branch, TMPDIR in the worktree):
  - `rg -n "regenerate TRACKER|regenerate the tracker|add it to TRACKER" .plan/PROTOCOL.md .tasks/README.md` -> exit 1 (no match)
  - `rg -n "TSL_CHECK_TRACKERS=1" .plan/PROTOCOL.md` -> lines 20, 171-172, 210 (§9 sentinel), 255 (§14)
  - `node scripts/check-plan.mjs` -> exit 0 (457 tasks valid; the two stale-tracker warnings are the branch-advisory case); `node scripts/check-front-hygiene.mjs` -> exit 0; `pnpm typecheck:packages` -> exit 0; `pnpm vitest run tests/check-plan.test.ts` -> exit 0
  - `git diff b51ee6a8 HEAD`: PROTOCOL, README and this task file only; every `tracker.mjs` line (PROTOCOL 129, 244, README 79) identical to base; no heading or anchor moved
  - fresh clone of main (scratchpad `rv12`, `dryrun.sh` rerun with the fixtures made claimable: `depends_on: []` and a private `touches` on T-TRK-21 and T-TRK-03; an unmodified T-TRK-21 fails the filing and the done-flip for fixture reasons, not text reasons: it depends on the todo T-TRK-10 and shares `tests/check-plan.test.ts` with T-BLT-27): claim `--write` 0, commit 0, `--check-trackers` 0; branch `check-plan` 0, branch `--check-trackers` 1, branch step 10 default 0 and with `TSL_CHECK_TRACKERS=1` 1; merge `--ff-only` 0, `--check-trackers` before `--write` 1, `--write` 0, tracker commit 0, `--check-trackers` 0; filing (new untracked task file, FINDINGS row, epic README, EXIT `depends_on`) `--write` 0, `git add` 0, commit 0, `--check-trackers` 0; stale reclaim `--write` 0, commit 0, `--check-trackers` 0
  - own variants in the clone: filing commit WITHOUT `git add` -> exit 1 (`pathspec ... did not match`), confirming the added line; step 10 on `main` with a stale tracker: default 1, `=0` 0, `=2` 1; detached HEAD: default 0, `=1` 1, `=0` 0, empty 0; squash variants as above
  - merge snippet run from the new text on the real repo (primary checkout under `.git/tsl-main.lock`): `node scripts/check-plan.mjs --check-trackers` exit 0, recorded in the merge section of the final report
- Tree: see the merge commit; base b51ee6a8
- Baseline-only: no full `pnpm check` (diff touches neither scripts/**, vitest.config.*, package.json, lockfile, lakefile, lean-toolchain nor schema.ts); no generator input changed
- Probes: doc mutations, own: remove `git add` (killed by the dry run), squash `-- <paths>` (survivor of the implementer's dry run, killed now and the text fixed), `TSL_CHECK_TRACKERS=2` row (matches "any other value leaves the branch rule in force")
- Regenerated artifacts: unchanged
- Flakes: none; load average 39 at the gate run
- Evidence: scratchpad `rv12/`, `dryrun.sh`
- Deviations: (1) no "§6.5" heading: accepted, §6 step 5 edited in place, no anchor moved. (2) `git add <new task file>` in the filing snippet: accepted and required (`git commit -- <path>` rejects an untracked file; reproduced). (3) G2 wording not word-for-word between PROTOCOL (one block with comments) and README (prose plus block): accepted, the same steps, files, commit shape and gate in both; the task text asked for "the same wording" but the two documents have different forms
- Open: (a) PROTOCOL §11 rule 9 ("Never edit a file in the primary checkout except the claim commit. All task-file, handoff and status edits happen in the task's worktree.") now conflicts literally with the §5 filing, merge tracker and stale-claim-release plan commits, which §5 (lock "protects every other mutation of main: merges, status flips, TRACKER regeneration"), §6 step 5, §9 and the repo history all already do. Not amended here: rewording a rule is a §10 finding per the task's Pitfalls. Suggested wording: "Never edit a file in the primary checkout except in a plan commit under the §5 lock (claim, filing, merge tracker regeneration, stale-claim release). Task-file, handoff and status edits for your own task happen in its worktree." (b) the merge snippet does not guard a failed `git merge --ff-only` (it would run `--write` and a no-op commit on an unchanged main; harmless, exit 1 at the commit); a `|| { release; exit 1; }` guard like the claim snippet's would be tidier. (c) T-OUT-10 and earlier reviews committed the trackers on the branch in the reviewer's last commit and ff-merged ("review handoff, status done, trackers"); the new §9 text puts the tracker commit after the merge on `main` instead, which also keeps §5's "never on task branches" true. Both are consistent with `--check-trackers` exit 0 on main
- Next: T-TRK-10 may claim (shim citations at PROTOCOL 129/244, README 79 still point at the shim).
