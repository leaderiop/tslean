---
id: T-P6-791
title: "A test file without a usable record does not hold the net open, and each run names its worktree"
phase: P6
lane: process
status: review
owner: obj-O3
claimed_at: 2026-12-31T19:40Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/net.mjs"
  - "scripts/lib/net.mjs"
  - "scripts/lib/test-reuse.mjs"
  - "scripts/lib/memory-scope.mjs"
  - "scripts/heavy.mjs"
  - "scripts/low.mjs"
  - "tests/net.test.ts"
  - "tests/test-reuse.test.ts"
  - "tests/test-reuse-commands.test.ts"
  - "tests/memory-scope.test.ts"
  - "tests/source-rows-guard.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-791 — A test file without a usable record does not hold the net open, and each run names its worktree

> **Filed 2026-12-31 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order after the count of this day.

## Goal

The net of T-P6-749 can be full, so that main's check reuses the records again; and the journal says which worktree a run belongs to.

## Why

The net has never been full. Four test files (`analyze-module-form`, `drt-module-form`, `emitted-form`, `written-export`) read `node_modules/.pnpm-workspace-state-v1.json`, which holds the path of the worktree and a time, so no record of another worktree counts in that of the net. Eight more read `.plan`, which changes with nearly every commit. Such a file kept the net open, and an open net makes every check of main run everything, six hours after the last such check: 34,000 s of processor time instead of about 3,300.

A file without a usable record runs in every check that reuses, so no record of it goes uncompared.

## Plan

1. A file without a usable record is no longer open. It still is when its record was wrong, when a run that did it again has not ended green, and when its record is too old.
2. The net names each such file with the reason. More of them than `MAX_WITHOUT_RECORD` hold it open.
3. The scope of a run has the name of its worktree in its description, beside the command.

Nothing about the reuse changes: `.pnpm-workspace-state-v1.json` stays an input. `scripts/lib/test-record.mjs` and `record-key.mjs` are not touched, since each record has their text in its key.

## Acceptance

- [ ] A test shows that a file without a usable record runs in every check that reuses, that of a gate and that of main, while the net is full
- [ ] A test shows that a file whose comparison or record is too old, or whose record was wrong, holds the net open
- [ ] The net names the files without a record and the reason; one more than the limit holds it open
- [ ] The description of a scope names the worktree and the command

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-31T20:13Z · a091-successor-2 · claimed → review
- Did:
  1. `scripts/lib/net.mjs`: a file without a usable record is no longer in `open`, but in `without`, a list of its own. It runs in every check that reuses, so it has no kept answer that could be wrong. The net is full only while that list has at most 46 files (`MAX_WITHOUT_RECORD`, the most that the net counted on 2026-12-31).
  2. These still hold the net open: a file in use that nobody compared within 30 hours, as before; a file whose records are all too old or cannot be read; one whose record was run again without a green end; and one whose record was wrong (`noteWrong`), until a comparison of a new record holds. `withoutRecord` in `scripts/lib/test-reuse.mjs` decides the second and the third, the note in `net.json` the last.
  3. `scripts/net.mjs` prints each file without a record with the reason, and says how many there are and how many may be.
  4. `describeRun` in `scripts/lib/memory-scope.mjs`: the journal now says `Started <scope> - in <worktree>: <command>` for the runs of `heavy.mjs`, `low.mjs` and the checks that move into a scope themselves. Seen in the journal with `low.mjs`.
- The reuse is not looser: `findRecord`, the keys and the inputs are as they were, `.pnpm-workspace-state-v1.json` among them. No file that is a part of every key has changed.
- Acceptance:
  1. Runs in each reusing check while the net is full: `tests/test-reuse-commands.test.ts`, "a file with an input that is another one each time …": the net says FULL and names the file; then the command of a gate, the test phase of the check of main and the gate's command again each run it. The same at the level of `startReuse` in `tests/test-reuse.test.ts`, "a file without a usable record runs in every check …".
  2. Too old, not green again, wrong: `tests/test-reuse.test.ts`, "a file whose record is too old …" and the row of the wrong record; `tests/net.test.ts`.
  3. 46 may and 47 may not: `tests/net.test.ts`. The reasons in the output: the first row above.
  4. `tests/memory-scope.test.ts`, "the journal gets the worktree and the command …".
- Runs before the rebase: the 30 test files that name a changed file, `node scripts/low.mjs -- node scripts/test-record.mjs run <files>`: exit 0, 30 passed, 1159 tests, 5 files reused. After that only the types of one row in `tests/test-reuse-commands.test.ts` changed.
- Runs on the rebased code: the 18 steps of `static-steps`, exit 0, with the types of the tests (61); `check-gate-readers.mjs --any`: ok, 1286 of 1287 files judged; the rows of the net in `tests/net.test.ts` and `tests/test-reuse-commands.test.ts`: green, 7 passed.
- `tests/source-rows-guard.test.ts`: 54 passed. The trial join of landing place 1 found it red: my new row there reads a helper and starts programs, so it is now in `LATER` with the reason. No tool on the branch had named this test.
- Whole suites: in the gate. No verdict changes.
- Tree: 307195928616edba4d0db9a2bffb7ea1480db387; base 95b053945, before this entry
- Baseline-only: no
- Probes: none
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: the commits of this branch
- Deviations: none
- Open:
  1. A gate that takes the green record of a whole suite (`REUSED`: same tree, packages and shell) runs no file of it, so also none without a record. That was so before. The check of main uses no records of suites.
  2. The limit is close: the net counted 46 at 16:17, and 37 about 20:38. With more than 46 it says OPEN and names them.
- Next: the text of PROTOCOL §9.2 about this is on main already (52cf0021d).
