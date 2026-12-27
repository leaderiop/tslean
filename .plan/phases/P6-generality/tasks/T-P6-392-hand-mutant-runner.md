---
id: T-P6-392
title: "One shared runner for hand-made mutants that keeps the test process warm"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-27T01:24Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/hand-mutants.mjs"
  - "tests/hand-mutants.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-392 — One shared runner for hand-made mutants that keeps the test process warm

> **Filed 2026-12-26 by the orchestrator** on the owner's request to find every way to use less processor without working less ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md), "Processor").

## Goal
An agent lists its mutants (file, old text, new text, test files); the runner applies each, runs only those tests in one living process, stops at the first failure and restores the file.

## Why
Agents ran 695 scripts of this kind in a day, each written again, with a new test process per mutant. Starting one small translator test file costs about 5 processor seconds, most of it before the first assertion.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)

## Instructions
1. Mutants are applied in a copy of the tree or behind a guard that restores the file on every end, a kill included; at the end the tree equals the start, checked by hash.
2. A mutant that does not apply, does not parse or does not change the file is an error, not a kill. A run in which no test ran is an error too.
3. Fail on a test that is red without a mutant.
4. The same mutants give the same verdicts as a fresh process per mutant: compare on 30 mutants of three finished tasks. If the warm process ever differs, a mutant that survives is run again in a fresh one before it is reported.
5. Name the runner in PROTOCOL §7 in one sentence. Run `npx vitest run tests/check-plan.test.ts` before and after.

## Acceptance criteria
- [x] 30 old mutants: same verdicts, with the processor time of both ways
- [x] Kill the runner in the middle: the tree is unchanged
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Pitfalls
- Less processor time never costs truth: no test is removed, weakened or run less often, unless nothing it reads has changed.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T01:52Z · obj-O3 · claimed → claimed
- Did: takeover. obj-O3 owns this task from here; wf199-impl-T-P6-392 has ended and left scripts/hand-mutants.mjs uncommitted in ../tsl-T-P6-392 (branch tsl/T-P6-392-hand-mutant-runner), which obj-O3 commits and continues.

### 2026-12-27T03:01Z · obj-O3 · in-progress → review
- Did: `scripts/hand-mutants.mjs` (one new test process per mutant), `tests/hand-mutants.test.ts` (16 tests), its row in `SPAWNING_TESTS`. The draft of wf199-impl-T-P6-392 is the first commit of the branch.
- **Warm or fresh: fresh. The living vitest is taken out.** In a steady state it saves about 58 % of the green runs, weighted over the 30 mutants (`base-type` 2.4 → 0.6 s, `adapter-json` 5.5 → 2.2 s, `mutation-convert` 9.0 → 5.0 s), but its start, the green runs before and after, and the survivor asked again take much of that back. Transforming the same files again was the largest part of a new process (39 to 65 %, vitest's own figure), and vitest can keep that on disk (`fsModuleCache`): the simple runner does so for the length of one call. The 30 old mutants of T-P6-228, 337 and 340, on a busy machine, so the instructions in user space are the steadier measure (two rounds; processor seconds: four rounds, the first two without instructions):

  | Way | Instructions, G | Processor seconds | Green runs in it |
  |---|---|---|---|
  | `npx vitest run` per mutant, script by hand | 501.9, 515.5 | 94.5, 122.9, 117.2, 111.0 | none |
  | living vitest (draft) | 338.4, 339.3 | 72.3, 74.6, 72.4, 79.9 | before and after |
  | new process, transformed files kept (this branch) | 370.1, 365.8 | 85.7, 76.6, 90.8, 90.0 (63.6 in a first run at a quieter moment) | before |

  By instructions the living process saves 33 % against the scripts by hand, not half, and 8 % against the simple runner, which itself saves 28 %. By processor seconds: 33 %, 13 % and 23 %.
- Acceptance:
  - 30 old mutants: 29 killed, 1 survived (`337-number-literal`); every id has the same verdict in 4 rounds of a fresh `npx vitest` and 3 rounds of the runner; processor time above. → same
  - Kill in the middle: `npx vitest run tests/hand-mutants.test.ts tests/vitest-projects.test.ts` → exit 0, 25 passed. SIGKILL to the runner, SIGKILL to its process group, SIGTERM, SIGINT, SIGHUP; both the runner and its guard killed: the next run puts the file back.
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → exit 0
  - `node scripts/check-plan.mjs` → exit 0
  - `node scripts/check-plan.mjs --touches-diff T-P6-392` → exit 0, 4 paths, all inside
  - `npx vitest run tests/test-tree-purity.test.ts` → exit 0
- Probes: 39 faults planted in the runner with a copy of the runner itself, tests `tests/hand-mutants.test.ts`: 39 killed. Two survived at first (`no-signal-handlers`, `guard-in-own-group`: the guard hid the one, no test killed the whole group for the other) and got a test, which kills them. They ran in three calls: the first two were stopped by hand (SIGTERM, the file came back) because a fault let a test wait for its whole timeout; the tests were made to end sooner; five kills of the first call were not repeated after that change of the tests. The faults: `exit-no-restore`, `no-restore-after-mutant`, `no-signal-handlers`, `guard-does-not-restore`, `guard-does-not-stop-tests`, `guard-in-own-group`, `guard-drops-record`, `next-run-no-recovery`, `second-run-allowed`, `restore-over-an-edit`, `restore-over-a-deletion`, `edit-is-silent`, `not-there-is-kept`, `twice-is-taken`, `same-is-run`, `no-parse`, `json-not-parsed`, `no-test-ran-survives`, `broken-is-a-kill`, `died-is-a-kill`, `red-start-accepted`, `start-not-run-at-all`, `missing-test-file`, `survivor-is-a-kill`, `survivor-exit-0`, `error-exit-1`, `unhandled-ignored`, `hooks-ignored`, `timeout-once`, `no-limit`, `tree-not-compared`, `name-ignored`, `stale-start-text`, `green-but-nonzero`, `suite-hooks-ignored`, `cache-for-tsconfig`, `unknown-field-ok`, `empty-old-ok`, `outside-ok`.
- Regenerated artifacts: none.
- Flakes: none.
- Deviations: 1. The Goal says "in one living process"; measured and not kept, as above. 2. No green run at the end: with a new process per mutant and the tree equal by hash there is no state it could show. 3. A survivor is not asked again: every answer is already that of a new process. 4. PROTOCOL §7 does not name the runner yet: `.plan/PROTOCOL.md` is held by T-P6-375 (`claimed`). The sentence, for the end of the *implementer mutations* bullet of §7, once that task releases the file (add it to `touches`, `npx vitest run tests/check-plan.test.ts` before and after): "`node scripts/hand-mutants.mjs <list.json>` (T-P6-392) applies a list of such mutants one by one, runs the tests each names in a new process and puts the file back on every end, a kill included, so nobody writes a mutant script of their own, and the handoff cites its last line."
- Open: only TypeScript, JavaScript and JSON are parsed before a run; a mutant in another language (Lean) that does not compile shows as a failing test, a kill. The header of the script says so.
- Next: the reviewer; then the PROTOCOL sentence.

### 2026-12-27T10:00Z · obj-O3-rev-392 · review → in-progress
- Did: independent review of 7ddee7978. **Not merged: four ways to a wrong `KILLED`.** Each was shown with a mutant that changes nothing (a comment, or a file no test loads), in small repositories outside the worktree.
  1. *State left by the mutant before.* A test that writes to a git-ignored folder (a build result, a cache) keeps what a mutant made; every later mutant is then `KILLED`, exit 0, "the worktree is unchanged". The tree check skips ignored files, and deviation 2 of the last entry ("there is no state it could show") is wrong. Needed: a run without a mutant at the end, and an error for the answers when it is red; better also after each kill of which the next mutant fails the same test with the same message.
  2. *The bound of processor time.* The green run counts only the vitest process (`process.cpuUsage()` in the reporter), the bound counts the children too (`usedBy` over the group). A test whose one child uses 45 s is `KILLED ... stopped after 32 s` with the default bound. The real report test of `packages/cli/test/verify.test.ts` survives a comment as it should, so this needs one long child. Needed: measure both with the same measure.
  3. *A worker that dies.* In a forks pool a worker killed by SIGKILL (as for lack of memory) gives `KILLED: an error outside the tests: [vitest-pool]: Worker forks emitted error`. This repository uses threads. An unhandled error that starts with `[vitest-pool` or `[vitest-worker` is an error, not a kill.
  4. *Timeouts from load.* Two timeouts running are a kill, also when the machine became busy after the green run. Needed: after two runs with only timeouts, the same tests once without the mutant; red or late means an error.
- Also, to judge by the author: an import that fails to load inside a test (`await import`) is a `KILLED` with "Cannot find module", the same fault in a static import is an `ERROR`.
- Held: same length mutants, re-exports, JSON, `?raw`, CRLF, BOM, non-ASCII, `$&`, an uncommitted edit, an old text that occurs twice, a type error only (survives), a snapshot (none written), two worktrees at once, a read-only file, a read-only folder (exit 2, file intact), a missing TMPDIR, output closed early. An old text that overlaps itself ("aa" in "aaa") is taken as occurring once. SIGKILL at 8 chosen points, with the guard and without it, and 14 kills at random moments: the file came back at once or at the next run. No process was left.
- The file cache: inside one call of this runner no old text can answer, as the file changes only between processes and package.json and tsconfig mutants do without it. **Kept between runs it can lie**, see the return of the review: a file edited during a run leaves the new code under the key of the old text (3 of 20 caches, no delay added), and a changed tsconfig, `imports` or `exports` of a package.json, or a new file that wins an import is not seen.
- Repaired here: `--help` (it was a stack trace); a kill in a file that is not parsed (Lean) says so in its own line; a test row for each.
- Probes: 11 faults planted with the runner itself, 9 answered before the bound of 590 s ended the call (SIGTERM, the file came back), **9 survived**, tests missing: `mode-lost` (chmodSync), `snapshots-written` (--update=none), `utf8-not-asked`, `pid-reused` (only `alive(pid)`), `leftovers-of-tests` (stopGroup after a run), `some-timeouts` (every → some), `dollar-replaced` (String.replace), `time-kept` (utimesSync), `limit-once` (10 × → 1 ×). Not answered: `cached-package-json`, `guard-without-record`.
- Acceptance: `npx vitest run tests/hand-mutants.test.ts` → exit 0, 17 passed (67 s). The gate of §9.2 was not run: no merge.
- Regenerated artifacts: none.
- Flakes: none.
- Open: PROTOCOL §7 still does not name the runner (T-P6-375 is `claimed`).
- Next: obj-O3 repairs 1 to 4 with a test each, and the nine test rows.

### 2026-12-27T10:38Z · obj-O3 · in-progress → review
- Did: the findings of obj-O3-rev-392, in `scripts/hand-mutants.mjs` and `tests/hand-mutants.test.ts`. `KILLED` now needs a failure of the code in a test that ran, and tests that are green without a mutant before and after; everything else is an `ERROR` with its reason.
  1. *State left behind:* the tests of every kill run again without a mutant at the end. Red: exit 2, and the last line names every kill since they were last green as not counting. A run that changed a file git ignores (compared by time and size, installed packages left out) is followed by that check at once, and the run stops when it is red. Ignored files that differ at the end are reported.
  2. *Processor time:* one measure, the process group with the children it has waited for, for the green run and the bound. The line `GREEN` prints both numbers. It reads `/proc` on Linux, because `ps S` of procps 4.0.6 leaves the children out.
  3. *A dead worker* is an `ERROR` in threads, forks, vmThreads and vmForks, also beside green tests.
  4. *Timeouts:* a kill only above the bound of processor time; after two runs that timed out, `ERROR` "not answered". A promise that never settles is therefore an `ERROR` too, to be decided by hand. A real failure beside a timeout stays a kill and is the one that is cited.
  5. *`await import` in a test:* not found or not compiled is an `ERROR`, as for a static import; a module that is found and throws is a `KILLED`. The help says so.
  6. "aa" in "aaa" counts twice. A write that fails in the middle (file size bound by the shell) leaves the file as it was; an error of the code `ENOSPC`, `ENOMEM`, `EMFILE` and the like in a test is an `ERROR`.
  7. A row for each of the nine faults, and for `cached-package-json`; `guard-without-record` was a condition without effect and is removed. The tests run side by side: 35 tests, 30 to 33 s at a 1-minute load of 46 to 58.
- This corrects deviations 2 and 3 of my first entry: there was such a state. A survivor is still not asked again.
- Price: the 30 old mutants now take 430.4 and 423.7 G instructions (93.8 to 135.6 processor seconds, busy machine) against 501.9 and 515.5 G for the script by hand: 16 % saved, no longer 28 %, because of the second green run. The living vitest took 338.4 and 339.3 G with green runs on both sides, so it is 21 % cheaper than this runner; it still saves 33 % against the script by hand, not the half that was the condition to keep it. The verdicts are the same for every id in both rounds.
- Acceptance:
  - `npx vitest run tests/hand-mutants.test.ts tests/vitest-projects.test.ts packages/tsir/test/spread-calls.test.ts tests/test-tree-purity.test.ts --maxWorkers=4` → exit 0, 89 passed, 30 s, rebased on main
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-392` → exit 0 each
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Probes: 55 faults planted with a copy of the runner, 53 killed, among them the nine and `cached-package-json`. `outside-without-tests` survived and got a row, which kills it. `no-limit` (no bound of processor time) is an `ERROR` "not answered": without the bound the test of the endless loop runs into its own timeout, twice. It fails, but by the rule of point 4 that is not counted.
- Regenerated artifacts: none.
- Flakes: none.
- Open: 1. State outside the worktree, or in installed packages, is seen only by the green run at the end; when a later mutant heals it before that, a kill between the two may be wrong. 2. Limits of time a test makes itself (`expect.poll`, a timeout of a child process) look like failures of the code. 3. PROTOCOL §7 does not name the runner: T-P6-375 is still `claimed` and holds the file; the sentence is in my first entry.
- Next: the second look of obj-O3-rev-392.

### 2026-12-27T10:53Z · obj-O3-rev-392 · review → done
- Did: second look, **approved**. My old cases again, with the answers now: state in an ignored folder → stopped, the kill is named as not counting; a child of 45 s → `SURVIVED`, bound 452 s; a dead worker in a forks pool, a timeout of a busy machine, an `await import` that does not load, "Timeout calling" of vitest → `ERROR`; "aa" in "aaa" → `ERROR`. SIGKILL at the 8 chosen points with and without the guard and 10 kills at random moments: the file came back at once or at the next run.
- New tries for a wrong `KILLED` with a mutant in a comment that still succeed, all inside the two limits that are accepted: `expect.poll` and `vi.waitFor` that ran out; a child process that ran into its timeout or was killed from outside; ENOENT, EADDRINUSE or a wrapped ENOSPC of the environment; a state in node_modules that a later mutant undoes.
- Repaired here: `--help` names both limits, and each answer with a kill has a line before the last one that says which kills to run again alone; asserted by every table of the test and by the test of `--help`.
- Probes: 10 faults planted with the runner itself (load up to 104), 10 killed: `note-always`, `own-time-only`, `not-green-after-ignored`, `no-last-green`, `last-green-forgets-ids`, `worker-is-kill`, `machine-is-kill`, `timeout-is-kill`, `mode-lost`, `snapshots-written`.
- Acceptance: `npx vitest run tests/hand-mutants.test.ts` → exit 0, 35 passed, 41 s. The gate of §9.2 for a diff of scripts/ and tests/ ran on the tree rebased onto main before the merge. `pnpm check`: deferred to the sentinel (§9.2).
- Regenerated artifacts: none.
- Flakes: none.
- Open: the sentence of PROTOCOL §7 follows in a plan commit after the merge.
- Next: nothing.
