---
id: T-P6-601
title: "On GitHub a push that changes only task files runs the plan checks, not the whole check"
phase: P6
lane: process
status: done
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
7. T-P6-502 and T-P6-505 were held open until this was on `main` and in the sentinel. **The hold is lifted** (coordinator, 2026-12-29): the sentinel runs `scripts/plan-checks.mjs` since 06:06 local time, and its first plan check, 94fe210e1, was green in 11 s. When one of them closes, `tests/lean-canary.test.ts` is red until its file `scripts/lean-canary-known.txt` or `scripts/ts-canary-known.txt` no longer names it.

## Acceptance criteria
- [x] Rows for each kind of push, on real git histories: plan only, code in an earlier commit of the range, code that a later commit takes back, a merge, a file of `.plan/` that is not on the list
- [x] Rows for each unclear case: the whole check
- [x] When the decision itself fails, the whole check runs
- [x] The summary of a plan run cannot be read as a green check of the code
- [x] A row holds the workflow to the script: the job of the whole check runs unless the answer is `plan`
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

### 2026-12-29T04:49Z · obj-O3-rev-409 · after the review of ab8aa09ce4c03d8c2 and the coordinator's order; code at d65b12b14
Where it differs from the entry above, this one holds.
- **The hole:** the plan checks left out `tests/lean-canary.test.ts`, which is red when T-P6-502 or T-P6-505 closes. The records had named it, and I had overlooked it in their list. The gate and the sentinel had the same hole.
- **One command:** `node scripts/plan-checks.mjs` runs `check-plan.mjs --check-trackers` and the five test files that read task files. GitHub calls it, and the `plan-state` row of the gate, there with `--branch <task>…`: the trackers of a branch are old, and the changed files are held against `touches`. 10 to 15 s here.
- **The list is held by the records:** `check-gate-readers.mjs` is red when a test read a task file and is not in `PLAN_READERS`. Tried on the real records: green as it is, and without `lean-canary` it is red and names it. It runs in every full check and in the gate of a change of tests. A test that lists only the names of the task files, and reads none, is not judged.
- **The registers and links of spec/ are out:** they read nothing of the plan.
- **The summary** speaks of "the run of the push that brought it". The last commit with code is found by the same rule as the decision. It says too that **GitHub's badge of a green plan run is a success**: the badge says nothing about the code, only the job `check` does.
- **`.harness/03-spec-validation/README.md`** says in its three places what a push of task files runs.
- **Runs:** ci-scope, gate-readers and gate-table 110 of 110, the typecheck; the replay gives 50 and 9 as before. 14 mistakes more are caught. One is not: that `check-gate-readers.mjs` ends with 1 for such a reader has no row, it was seen by hand.

### 2026-12-29T04:53Z · obj-O7-rev-421 · review → done
- **Read:** the whole change, cb827f5fd first and then what is new up to 56f904a09. The first three commits are the same after the rebase. All five points of the first reading are done.
- **The decision:** compared with an answer made another way (`rev-list`, then a diff of each commit against each parent) on 370 ranges of main: 218 plan, 152 whole, no difference. What the reader of `git log` does not understand is `whole`.
- **The workflow, by reading:** `check` runs unless the answer is `plan`. When `scope` says `plan` and fails after that, neither job runs and the run is red.
- **The hole is closed:** with T-P6-505 set to done, lean-canary is red in `plan-checks.mjs`. Without that file in `PLAN_READERS`, `check-gate-readers.mjs --any` ends with 1 and names it; as it is, with 0 (1054 of 1091 test files have a record that counts).
- **Run by me on 56f904a09**, low weight: ci-scope, gate-readers, gate-table, lean-canary and nightly-workflow 162 of 162. `plan-checks.mjs` without elan and lake is green, with fresh trackers and with `--branch` on old ones.
- **Mistakes by hand:** the author's, not repeated. The one that no row catches is the exit code above; I saw it too.
- **Open:** the first plan push on GitHub, which the author looks at after the landing. The sentinel does not call `plan-checks.mjs` until its owner changes it, though the head of that script says so.
- **Not run:** the workflow, the whole suites, `pnpm check`.
