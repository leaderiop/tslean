---
id: T-P6-601
title: "On GitHub a push that changes only task files runs the plan checks, not the whole check"
phase: P6
lane: process
status: review
owner: obj-O3-rev-409
claimed_at: 2026-12-29T04:34Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - ".github/workflows/check.yml"
  - "scripts/ci-scope.mjs"
  - "tests/ci-scope.test.ts"
  - "scripts/lib/gate-rules.mjs"
  - "scripts/plan-checks.mjs"
  - "scripts/check-gate-readers.mjs"
  - "tests/gate-readers.test.ts"
  - "tests/gate-table.test.ts"
  - ".harness/03-spec-validation/README.md"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-601 — On GitHub a push that changes only task files runs the plan checks

> **Filed 2026-12-29T04:34Z under PROTOCOL §16** (O3) by obj-O3-rev-409, on the coordinator's order. Owner: obj-O3-rev-409. Reviewer: ab8aa09ce4c03d8c2.

## Goal
A push to `main` that changes only task files, trackers and the list of objectives runs the plan checks. Every other one runs `pnpm check` as before.

## Why
`.github/workflows/check.yml` runs the whole check, 97 minutes, for every push, and most pushes change only the plan. On 2026-12-29 ten or more ran at once, so the result for a commit with code comes hours later.

## Instructions
1. A script decides, not an expression of the workflow. The paths are those of the sentinel: `.plan/phases`, `.plan/TRACKER.md`, `.plan/OBJECTIVES.md`, `.tasks/epics`, `.tasks/TRACKER.md`. Any other file, `.plan/PROTOCOL.md` too, asks for the whole check.
2. The whole range counts, `before` to `after`, each commit of it. A first push, a missing or unknown `before`, a forced push, or anything else that is unclear means the whole check. So does a pull request or a run by hand.
3. The plan checks: `check-plan.mjs --check-trackers`, as the sentinel does, and the quick checks and tests that read these files.
4. The summary says which of the two it was. For a plan run it names the last commit with code and says that this run tells nothing about it: that commit can be red, or still running.
5. No step and no test is dropped for code. No run in progress is cancelled.
6. One command runs the plan checks, `node scripts/plan-checks.mjs`. GitHub and the gate call it, and the coordinator puts it into the sentinel. The tests in it are those that read task files; `check-gate-readers.mjs` is red when the records show one more.
7. **T-P6-502 and T-P6-505 are not set to `done` before this is on `main` and in the sentinel** (coordinator). `tests/lean-canary.test.ts` is red then, and today neither the gate nor the sentinel runs it for a change of tasks.

## Acceptance criteria
- [ ] Rows for each kind of push, on real git histories: plan only, code in an earlier commit of the range, code that a later commit takes back, a merge, a file of `.plan/` that is not on the list
- [ ] Rows for each unclear case: the whole check
- [ ] When the decision itself fails, the whole check runs
- [ ] The summary of a plan run cannot be read as a green check of the code
- [ ] A row holds the workflow to the script: the job of the whole check runs unless the answer is `plan`
- [ ] The first plan push after the landing is looked at on GitHub, with its time
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T04:40Z · obj-O3-rev-409 · ready for review at dc083753e
- **How it works:** `check.yml` has three jobs. `scope` asks `scripts/ci-scope.mjs`. `plan checks only (code NOT checked)` runs when the answer is `plan`. `check` is as before and runs in every other case, also when `scope` fails or says nothing.
- **Stricter than the sentinel** in three things: each commit of the push counts, not only the difference of its ends; below `.plan/phases/` and `.tasks/epics/` only `.md` files count as the plan; a link or a program there is code.
- **The plan checks:** `check-plan.mjs --check-trackers` as in the sentinel, the `documents` row of the gate, and the four test files that read the task files as they are, by the records. 15 s here on a busy machine, without the install.
- **Replay:** of the last 59 real pushes 50 would have been `plan` and 9 `whole`.
- **Runs:** 9 test files, 236 of 236, 41 of them new; the typecheck. 22 mistakes by hand in the decision and the workflow are caught, two of them only by rows they asked for.
- **What a list of runs still shows:** GitHub calls a plan run a success like any other. Who asks whether a commit is green has to look at the job `check`, which is skipped there, or at the summary.
- **Not tried:** the workflow itself. Only GitHub runs it: the first plan push after the landing has to be looked at, with its time.
- **Not changed:** `.harness/03-spec-validation/README.md` says that CI runs `pnpm check` and nothing else. For a plan push that is no longer so.
