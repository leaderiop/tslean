---
id: T-TRK-12
title: "Update claim/merge snippets for federated trackers (PROTOCOL §5/§9 and .tasks/README.md)"
phase: TRK
lane: process
status: claimed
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
- [ ] `rg -n "regenerate TRACKER|regenerate the tracker|add it to TRACKER" .plan/PROTOCOL.md .tasks/README.md` finds no unqualified instruction: each one names `node scripts/check-plan.mjs --write` and both tracker paths (or says "both trackers" next to the command).
- [ ] `.tasks/README.md` has a merge/status-commit snippet; every snippet in PROTOCOL §5/§9 and the README passes the scratch-clone dry run, exit codes recorded.
- [ ] `git diff main --stat` lists only `.plan/PROTOCOL.md`, `.tasks/README.md` and the task file; `git diff` shows no change to lines 129, 244 (README 79) beyond renumbering-free context.
- [ ] `rg -n "TSL_CHECK_TRACKERS=1" .plan/PROTOCOL.md` finds the detached-worktree instruction in §14 or §15 and in the §9 sentinel text (G1).
- [ ] PROTOCOL §5, §6.5 and §8 each say that every plan commit on `main` runs `--write` and commits both trackers; the §6.5 filing steps are complete and copy-pasteable (G2); the scratch-clone dry run covers a filing commit.
- [ ] **Acceptance wording note.** T-TRK-11's criterion "the reviewer runs step 10 on the rebased branch with `TSL_CHECK_TRACKERS=1`" can only exit 0 **after** the merge, because trackers are stale by design on a branch (PROTOCOL §5 forbids editing them there). The PROTOCOL/README text must therefore tell a reviewer to run the strict form on the merge result (after `--write`), not on the branch before it; say so in one line next to the `TSL_CHECK_TRACKERS=1` instruction.
- [ ] `node scripts/check-plan.mjs --check-trackers` exits 0 on the merge commit.
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **No behaviour claims beyond what T-TRK-11 merged.** If T-TRK-11 changed the override name, use the merged name.
- Do not edit another in-flight task's file or the shim citations (T-TRK-10 owns them).
- PROTOCOL edits are process-document edits, not spec/ text: no CCR. If any change would alter a rule rather than a command (for example who may regenerate a tracker), stop and file a PROTOCOL §10 finding.

## Out of scope
- Deleting the shim and its citations (T-TRK-10). Any code (T-TRK-11).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
