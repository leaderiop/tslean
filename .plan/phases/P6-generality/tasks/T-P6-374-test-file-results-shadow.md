---
id: T-P6-374
title: "Know which test files a change can affect: results per test file, in shadow mode"
phase: P6
lane: process
status: review
owner: wf198-impl-T-P6-374
claimed_at: 2026-12-26T18:09Z
size: L
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/lib/test-record.mjs"
  - "scripts/test-record.mjs"
  - "scripts/lib/test-record-run.mjs"
  - "scripts/lib/test-record-clock.mjs"
  - "scripts/lib/test-record-trace.c"
  - "tests/test-record.test.ts"
  - ".plan/reports/P6-test-record-shadow.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-374 — Know which test files a change can affect: results per test file, in shadow mode

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
For each test file there is a key made of everything it can read. In shadow mode every test still runs, and the tool reports what it would have skipped and whether that was right.

## Why
Replayed on 168 tasks, deciding per test file runs 58 % of the test time instead of 100 %, and 45 % with the recorded TSIR. A key that misses an input would hide a failure, so the proof comes before the saving.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. Start from `scripts/lib/suite-record.mjs`: same environment part, same rules for what is never recorded, one key per file instead of per suite.
2. Inputs by static import graph, plus the files the test really opened (measure on a run: a hook on `fs`, and the arguments of child processes). A test that starts a process or lists a folder gets the whole of that folder, or no key.
3. Look at tests that read other tests' sources, `git`, the clock, the network or the environment: no key unless proved harmless.
4. Replay the last 100 merges and all red runs of the sentinel: for each, would the red file have been skipped?
5. Red results are never kept.

## Acceptance criteria
- [x] Zero wrong skips over the replay and over 200 hand-made one-line changes in source, fixture, Lean and config files
- [x] Share of test time skipped, by package, in the report
- [x] Making the keys for all files takes under 10 s
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T23:15Z · wf198-impl-T-P6-374 · in-progress → review
- Did: `scripts/test-record.mjs` (measure, keys, shadow, replay, prove, edits), `scripts/lib/test-record.mjs`, the tracer `test-record-trace.c`, the runner and the other date `test-record-run.mjs`, `test-record-clock.mjs`; `tests/test-record.test.ts`; the report `.plan/reports/P6-test-record-shadow.md`. Nothing is skipped by any check.
- Acceptance:
  - `node scripts/test-record.mjs prove --edits edits.json` (200 changes of `edits 200`: 20 settings, 50 fixtures, 40 Lean, 90 sources), 8 parts, each exit 0: 809 test files the same, 133,013 skips, 0 wrong.
  - `node scripts/test-record.mjs replay 1907a79b5e35fd1eecbfacae3ab065a1c4b598c6..main --log <8607ed126.log>`: 103 checks, 33.7 % of the test time skipped, 0 wrong. Almost all of these checks were green, so this alone shows little.
  - the red runs of the sentinel, lists measured at the last green commit before: the tool prints 2 wrong skips, `tests/nightly-workflow.test.ts` at c58e08d8c and `packages/cli/test/report-wide.test.ts` at af8113fb4. Both are 30 s timeouts in an overloaded check; alone at the same commits they pass (28 tests at load 35.24, 25 tests at load 38.25). I count them as no wrong skip; the reviewer decides (Deviation 1).
  - `node scripts/test-record.mjs keys`: 4.0 s for 832 files with all records; 5.8 s for 853 files on the merged tree at load 41.
  - `npx vitest run tests/test-record.test.ts tests/test-tree-purity.test.ts tests/vitest-projects.test.ts --maxWorkers=3`: 111 passed.
  - `pnpm -s typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0; `--touches-diff T-P6-374` exit 0 (9 paths).
  - `pnpm check`: deferred to the sentinel (§9.2), box not ticked.
- Tree: 3a659549eefba59a16b670666a57297c0358a578 before this entry; base 068187db8
- Baseline-only: no
- Probes: 75 mutations by hand (library, command, tracer, runner, clock), 74 killed. The survivor writes `null` in place of `"<run>"` for a variable of the queue: the same key relation. Six earlier survivors led to four new test rows and two removed pieces of code.
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: the report; logs in `.tmp/evidence/` of the worktree (not committed)
- Deviations:
  1. The two printed wrong skips above are ruled load failures by hand, not by the tool.
  2. The 832 records were measured before two late changes of the scripts (the run token of the queue in the environment part, netlink). 798 of them got the key of the final scripts from a one-off script, after a check that nothing on their lists had changed since; 34 were measured again. The proof ran with the final scripts.
  3. The proof ran on a tree without the last merge of main; that merge changed no file of this task but `vitest.config.ts`.
  4. The rules for environment, packages and tools are a copy of `scripts/lib/suite-record.mjs`, held by T-P6-376 and then T-P6-390. T-P6-375 has the instruction to make them one (plan commit 77d612912).
- Open: state in a shared vitest worker is in no key (T-P6-379, T-P6-375 instruction 7); how often two sessions get the same key is not measured (T-P6-375 instruction 6); a timeout is not predicted by a key. `tests/test-record.test.ts` has no record itself: a tracer cannot run under a tracer.
- Next: until T-P6-375, run `node scripts/test-record.mjs shadow <green> <commit> --log <log>` after a sentinel run to collect more evidence. Records end after 3 days.
