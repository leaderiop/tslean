---
id: T-P6-116
title: "A package suite that passed on a tree is not run again on the same tree"
phase: P6
lane: process
status: review
owner: wf138-impl-T-P6-116
claimed_at: 2026-12-24T02:09Z
size: M
priority: critical-path
depends_on: [T-P6-115]
human_gate: null
touches:
  - "scripts/heavy.mjs"
  - "scripts/lib/suite-record.mjs"
  - "tests/suite-record.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-116 — A package suite that passed on a tree is not run again on the same tree

> **Filed 2026-12-23 by the orchestrator** after the owner's message of the same day ("a better solution to have a better developement experience, we are wasting a lot of time").

## Goal
A reviewer, a fix round or a rebase over plan-only commits reuses a recorded green suite of the same code instead of repeating it.

## Why
Measured from the agent logs of waves wf132 to wf136 (87 agents, 57.0 agent-hours; each call is counted once, by its main command): full checks 14.2 h, targeted tests 9.4 h, whole package suites 8.9 h, waits for load 6.4 h, other waits 6.8 h, thinking and writing 4.4 h.

The 87 agents were 25 implementers, 36 reviewers, 13 fixers and 13 trains. Reviewers repeat the whole suites that the implementer has just run, often on the same code.

## Decision
- This is finding T4 of `.tasks/FINDINGS.md` again (the full check is slow and oversubscribes the machine). It is filed in P6 so that the running programme exit T-TRK-EXIT is not reopened. Related: T-P6-115.
- D-01 (the full check stays a gate every task can rely on). No assertion is removed and no merge skips the full check.

## Read first
- PROTOCOL §7, §9, §9.1 step 6

## Instructions
1. `scripts/heavy.mjs --kind suite` records command, git tree hash without `.plan/` and `.tasks/`, toolchain versions, exit code, counts and time. It records only a clean worktree.
2. The same command on the same recorded tree prints the record and exits 0. A red run is never reused. `--fresh` runs it anyway.
3. Amend PROTOCOL §9: the reviewer may rely on a record made by the script, and still runs the task tests, their own mutants and their own probes. The full check before a merge is never reused.
4. Decide whether files the suites read under `.plan/` or `.tasks/` make the exclusion unsafe; if so, hash those too.

## Acceptance criteria
- [x] `npx vitest run tests/suite-record.test.ts` → exit 0: reuse on the same tree, a run on a changed source, fixture, lockfile or dirty worktree, no reuse of a red run
- [x] `npx vitest run tests/check-plan.test.ts` → exit 0
- [x] `node scripts/check-plan.mjs` exits 0
- [ ] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- A record typed by hand in a handoff is no evidence; only the script writes one.

## Out of scope
- Reusing full checks.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T03:23Z · wf138-impl-T-P6-116 · in-progress → review
- Did:
  - `scripts/lib/suite-record.mjs`: `suiteKey` hashes everything a package suite could depend on; `writeRecord`, `readRecord`, `greenCounts`. Records are in `${XDG_CACHE_HOME:-~/.cache}/tslean/suite-record`, for at most three days.
  - `scripts/heavy.mjs`: `--kind suite -- npx vitest run packages/<pkg>` looks for a record before it queues and again when it is admitted, prints `REUSED …` and exits 0, or runs and prints `RECORDED …`. `--fresh` runs anyway. Other commands and full checks have no record.
  - PROTOCOL §9 (Recorded suites) and §14. `vitest.config.ts`: one `SPAWNING_TESTS` entry (§8, not in `touches`).
- What is in the key: the command, every committed file (content and mode read from disk, not taken from the git index), the content of `node_modules`, the versions of node, Lean and z3, host, kernel, time zone, every environment variable except those that name the session, and the script itself. No key, so the suite runs: a modified, untracked or unusual ignored file, `TSL_LAKE`, a package linked from outside, a tool that fails, GitHub Actions, `TSL_CHECK_PROFILE=local`. No record: an edit during the run (also one taken back: change times), a stopped suite, output without a green summary. A red run replaces the green record of its key.
- Instruction 4: leaving out all of `.plan/` and `.tasks/` is **unsafe**. The seam gate (`scripts/check-lean-seam.mjs`, run by `packages/cli/test/lean-toolchain.test.ts`) scans every `.ts`/`.mjs` file of the repository, those directories included. Only their `.md` and `.json` files are left out; a program there counts. Evidence: the access times over a whole `packages/cli` run (0 of the `.plan/` and `.tasks/` files read), and a test that no file of `packages/` names the two directories outside a comment. The access times of the other five suites were not measured. The suites under `tests/` do read the plan, so only package suites have a record.
- Not in the key: `.lake/build` (Lake brings it up to date from the committed sources), system libraries and the date (bounded by the three days). The checksum finds a damaged record, not a forged one.
- Acceptance:
  - `npx vitest run tests/suite-record.test.ts` → exit 0, 61 passed
  - `npx vitest run tests/check-plan.test.ts` → exit 0 (before and after the PROTOCOL edit)
  - `node scripts/check-plan.mjs` → exit 0
  - `TSL_CHECK_PROFILE=ci pnpm check` exits 0: deferred to §9 step 5
- Full check (§7 exception (a)), `node scripts/heavy.mjs --kind full -- env TSL_CHECK_PROFILE=ci pnpm check` on tree 090158a3b → **exit 1**: every check-step green, 18390 tests, the 3 known failures and **1 unexpected**: `tests/test-tree-purity.test.ts` "holds for every script". It was mine: the tripwire is not scope-aware and took a local name `dir` for a repository path. Fixed by renaming the variable (one function, no change of behaviour). Final tree: `npx vitest run` of test-tree-purity, suite-record, heavy-queue, check-plan, vitest-projects, pipe-12-lean-scripts and `packages/cli/test/lean-toolchain.test.ts` → exit 0, 431 passed. The full check was not repeated: the reviewer's one run covers the final tree. An earlier start was stopped by me after a minute, to add the rule for stopped suites. baseline-only: no (before the fix).
- Gates: `pnpm typecheck:packages` 0 (no typed file changed since); `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-lean-seam.mjs` 0; `node scripts/check-plan.mjs --touches-diff T-P6-116` 0.
- Package suites: none is touched. `packages/cli` ran for the access times → exit 0, 991 passed. Its first run was red: the seam gate found my first version (it started Lean by name; now the Lean port is asked), and two load flakes, `analyze.test.ts` "analyzes a project and writes a schema-valid report" (30 s timeout) and `drt-gate.test.ts` "a request that never answers is div?". 1-minute load 23.5 at the start of that run and 18.3 after its end (not read at the moment of the failures); the three files alone → 141 passed, load 16.5 after.
- Measured: `packages/tsir` REUSED in 0.6 s, against 49 s with its wait in the queue; the same record answered in a second worktree with its own installation (2.8 s); one edited line there made it run, without a record. For `packages/cli` a reuse saves about 7 minutes of run time.
- Mutations: 68 hand-applied, all killed by `tests/suite-record.test.ts`. By guard → killing test:
  - record directory (Actions, `local`, relative XDG path) → "none are kept on GitHub Actions …"; command grammar → "the whole of one or more packages …", "other commands and the full check always run"
  - `GIT_*` removed, git exit code → "the caller's GIT_* variables …", "an index that git cannot read"; status, untracked, ignored, `.plan/` pattern → "a dirty worktree always runs", "an ignored file that is not known", "a commit of .plan/ …", "a program in .plan/"
  - content, mode, link of a committed file → "keeps the size and the time", "an execute bit", "a committed link"; installed files, start scripts, links in and out, pnpm's own files, no installation → "changes with an installed …", "a package linked …", "is the same for another session …"
  - each part of the key (command, tree, installed, tools, zone, environment), session variables, repeated PATH entries, `<root>` → "changes with …", "is the same in another worktree"; missing and failing tools → "a missing tool …", "a tool that fails", "a compiler that fails"
  - change during the run (key, change time) → "a worktree that changed during the run"; summary → "exit 0 without the summary", `greenCounts`; signal, stopped suite → "a suite ended by a signal", "a suite that was told to stop"; red replaces green → "a red run takes the green record …"; key, checksum, exit code, age, future, cleanup → "the record file"
  - `--fresh`, both look-ups, open pipe, unwritable directory → the tests of the same names
  - Survivors on the way: the git exit code (test added), the grammar check in `heavy.mjs` (assertion added), an explicit slot release that the exit handler already does (removed).
- Open: a caller whose PATH or other environment differs from the recorded run gets no reuse, by design. T-P6-118 adds another reader of green results; it does not share this key. / Next: review; §7 exception (a) makes it a solo full check.
