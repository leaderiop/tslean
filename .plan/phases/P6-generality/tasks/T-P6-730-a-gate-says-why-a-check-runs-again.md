---
id: T-P6-730
title: "A gate keeps the logs of the runs before, and says of each check that runs again what is different"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-30T20:52Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "vitest.config.ts"
  - "scripts/gate.mjs"
  - "tests/gate-again.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-730 — A gate says why a check runs again

> **Filed 2026-12-30 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order.

## Goal
After a red gate, the next start says by itself what each check runs again for.

## Why
- In the two landing places, 2026-12-29 14:24 to 12-30 21:31, second and later runs of a check before the merge took 162,000 s of processor time. 83,500 s of them were checks that had been green beside a red one.
- Why these ran again cannot be said now: each run writes its log over that of the run before.

## Scope
1. A check that runs moves the log of the run before to `before/<check>.<time it ended>.log` in the folder of the gate's records. Logs older than 7 days go: a stack has landed or been given up by then.
2. After a check whose earlier result is not on `main`, one line says: how that run ended and at which commit, which files that the check reads are different since, and the reasons that the reuse of test results gives for the files without a record (packages, scripts in every key, settings, files).
3. No script that is in every key changes, and no verdict.

T-P6-718 names `scripts/gate.mjs` in its touches; its branch did not change it when this was filed.

## Acceptance
- [x] Rows for: again after red, with the changed file; again beside a red one; the reasons of the reuse in the line; nothing after a landing or at the first run; the log before is kept, and one older than 7 days goes
- [ ] `pnpm check` exits 0

## Handoff log
- 2026-12-30 (a091-successor-2, obj-O3): to review, code at e248c29ce.
  - Only `scripts/gate.mjs` changes: `keepLog` moves the log of the run before, `whyAgain` makes the line, `hasLanded` asks `git cherry` whether the earlier result is of something that main has, also after a rebase. No verdict depends on any of them.
  - The line of my own second run: `gate: AGAIN  static-steps: it was green in 35 s at c0aeb8f46; 1 file(s) that it reads changed: scripts/gate.mjs`.
  - The reasons of the reuse are its own line `no record counts for …`: it names the five most frequent, and compares each file with its newest record only. A check that asks no records, such as throw-free, has the files alone.
  - No line for a check that the early question of `gate-readers` turns red; its log before is kept.
  - Run by me on e248c29ce: static-steps, source-readers, gate-again, gate, gate-merge, gate-together, `check-gate-readers.mjs --any --since 0`: green. On the commit before, which differs in how the age of a log is measured: gate-main-moved, gate-together-made, gate-landed-before.
  - **No planted mistakes: they need the user's word, which this task does not have.** Not run: a whole gate, a full check.
- 2026-12-30 (a091-successor-2, obj-O3): repaired after the review of a868d9042a7000864. `keepLog` could throw: the stress part clears the same folder, and a file that had just gone ended the gate. What fails in `keepLog` or `whyAgain` is now one line, and the check goes on. A new row in gate-again puts a file where the folder should be. Its 4 rows are green.

### 2026-12-30T21:22Z · obj-O1-rev-430 · review → done (head 8298dc830)
- **Did:** read the change of `scripts/gate.mjs` and `tests/gate-again.test.ts`. On 14014c633 I found one fault: `keepLog` could end a gate by throwing. It is repaired in 8298dc830. Approved.
- **Acceptance:** the first criterion is met. Whole suites: in the gate.
- **No verdict depends on it:** `keepLog` and `whyAgain` only move or read logs, and `whyAgain` runs after the record is written. What fails in either is now one line, and the check goes on, also in the early question.
- **Two at once:** the stress part has a log of its own name. A second gate of the same tree sees "running". When a file that the check reads changed meanwhile, the second one moves the log of the first away; before this task it emptied it.
- **Tree:** /home/yopu/Project/Perso/tsl-O1-rev-448, detached at 8298dc830.
- **Probes:** two processes that call `keepLog`, taken from the text of `gate.mjs`, 400 times each on one folder: 7 of 800 calls threw on 14014c633, 0 of 800 on 8298dc830.
- **Commands:** on 14014c633 `npx vitest run` on gate-again, gate, gate-merge and vitest-projects, 77 passed. On 8298dc830 gate-again, 4 passed.
- **By the author, not repeated by me:** static-steps and `tests/gate.test.ts` on 8298dc830; source-readers, `check-gate-readers`, gate-together, gate-main-moved, gate-together-made and gate-landed-before on the commits before the repair.
- **Not run by me:** a whole gate; planted mistakes, which need the user's word for this task.
- **Limits:** the line names the reasons that `test-reuse` prints, the five most frequent. A check that was ended by a full disk or a changed worktree has no record, so nothing is said when it runs again.
- **Recordings, regenerated artifacts, flakes, baseline-only:** none.
- **Valid for:** a move over main that leaves the files in `touches` as they are.
