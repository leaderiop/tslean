---
id: T-TRK-12
title: "Update claim/merge snippets for federated trackers (PROTOCOL §5/§9 and .tasks/README.md)"
phase: TRK
lane: process
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-BLT-09, T-TRK-11]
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

## Acceptance criteria
- [ ] `rg -n "regenerate TRACKER|regenerate the tracker|add it to TRACKER" .plan/PROTOCOL.md .tasks/README.md` finds no unqualified instruction: each one names `node scripts/check-plan.mjs --write` and both tracker paths (or says "both trackers" next to the command).
- [ ] `.tasks/README.md` has a merge/status-commit snippet; every snippet in PROTOCOL §5/§9 and the README passes the scratch-clone dry run, exit codes recorded.
- [ ] `git diff main --stat` lists only `.plan/PROTOCOL.md`, `.tasks/README.md` and the task file; `git diff` shows no change to lines 129, 244 (README 79) beyond renumbering-free context.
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
