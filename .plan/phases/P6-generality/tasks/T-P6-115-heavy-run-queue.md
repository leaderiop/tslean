---
id: T-P6-115
title: "Heavy commands of all agents go through one machine-wide queue, and the merge train goes first"
phase: P6
lane: process
status: done
owner: wf138-impl-T-P6-115
claimed_at: 2026-12-23T18:36Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "scripts/heavy.mjs"
  - "scripts/lib/check-slots.mjs"
  - "scripts/run-check.mjs"
  - "scripts/check-steps/README.md"
  - "vitest.config.ts"
  - "tests/heavy-queue.test.ts"
  - "tests/check-slots.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-115 — Heavy commands of all agents go through one machine-wide queue, and the merge train goes first

> **Filed 2026-12-23 by the orchestrator** after the owner's message of the same day ("a better solution to have a better developement experience, we are wasting a lot of time").

## Goal
Full checks and whole package suites start only when the machine has room for them, and a running full check is not slowed by suites started after it.

## Why
Measured from the agent logs of waves wf132 to wf136 (87 agents, 57.0 agent-hours; each call is counted once, by its main command): full checks 14.2 h, targeted tests 9.4 h, whole package suites 8.9 h, waits for load 6.4 h, other waits 6.8 h, thinking and writing 4.4 h.

The §14 load guard is read once, before a run starts. On 2026-12-23 the check of wf136-train-4 started at a load of 22; the load was 66 ten minutes later and 209 at 19:00. After 50 minutes it was still running, with at least 13 unexpected test failures. The 1-minute load also reacts late, so waiting agents start together.

## Decision
- This is finding T4 of `.tasks/FINDINGS.md` again (the full check is slow and oversubscribes the machine). It is filed in P6 so that the running programme exit T-TRK-EXIT is not reopened. Related: T-TRK-02.
- D-01 (the full check stays a gate every task can rely on). No assertion is removed and no merge skips the full check.

## Read first
- `scripts/lib/check-slots.mjs` (the machine-wide slot of the full check: extend it, do not write a second mechanism), `vitest.config.ts` (`unitWorkers`, `spawnWorkers`)
- PROTOCOL §7, §9, §9.1, §14; `tests/check-plan.test.ts` (it parses PROTOCOL)

## Instructions
1. `node scripts/heavy.mjs --kind full|suite [--train] -- <command>` waits for a slot, runs the command, passes its exit code on and frees the slot. Slots are counted across worktrees, in a directory outside them.
2. While a `full` run is live, at most one `suite` run is admitted; without one, at most three. `--train` goes to the head of the queue. Choose other numbers if a measurement supports them, and record it.
3. A slot whose process is dead is freed. The load of other users still counts: no start above 24.
4. A full check runs vitest with 4 to 6 workers on a machine of 32 cores (`unitWorkers` is capped at 6). Measure an otherwise quiet full check with 4, 8, 12 and 16 workers (wall time, peak memory, failures) and give an admitted full check the best number; memory is 62 GB, shared with other users. Cap the vitest workers of an admitted run by its share of the cores (`TSL_TEST_WORKERS` or the existing knob of `vitest.config.ts`).
5. Amend PROTOCOL §7, §9 and §14: agents start these commands through the queue. Targeted tests stay outside it.

## Acceptance criteria
- [x] `npx vitest run tests/heavy-queue.test.ts` → exit 0: the limits, train first, a dead holder, exit code and signal passed on
- [x] `npx vitest run tests/check-plan.test.ts` → exit 0
- [x] `node scripts/check-plan.mjs` exits 0
- [x] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- Never stop or renice a process of another user.
- A killed agent must not leave the queue blocked.

## Out of scope
- The Stryker runner.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T21:09Z · wf138-impl-T-P6-115 · in-progress → review
- Did:
  - `scripts/lib/check-slots.mjs`: the slot mechanism takes a `kind` (`full`, `suite`). A waiting run is a ticket `wait-…` with the same owner record; it is admitted by a rename to `slot-<kind>-<i>`, under a one-slot gate of the same module. `nextInQueue` holds the order: one full check, three suites, one suite beside a live full check, train first. New: the load and 60 s settle guards, a zombie counts as dead, an owner's command group counts as alive.
  - **Defect fixed:** the default slot directory followed `TMPDIR`, which every agent points at its own worktree (§14), so each worktree had a private semaphore. It is now `~/.local/state/tsl-check-slots`.
  - `scripts/heavy.mjs`: the command, `--train`, `--status`, exit code and signals passed on, the command's own process group, and a watchdog that ends that group when `heavy.mjs` is killed outright.
  - `scripts/run-check.mjs`: uses the slot `heavy.mjs` holds; without it, the full check takes the same full slot itself (limits and order, no load guard, at most `TSL_SLOT_WAIT_MIN`). It refuses to run in a suite slot (exit 6).
  - `vitest.config.ts`: `TSL_VITEST_WORKERS` is clamped to 4..16 (was 4..6). An admitted full check gets 8 workers, a suite 4, less with fewer cores.
  - PROTOCOL §7, §9 step 5, §9.1 step 3, §14; `scripts/check-steps/README.md`.
- Acceptance:
  - `npx vitest run tests/heavy-queue.test.ts` → exit 0, 31 passed
  - `npx vitest run tests/check-plan.test.ts` → exit 0 (before and after the PROTOCOL edit)
  - `node scripts/check-plan.mjs` → exit 0
  - `node scripts/heavy.mjs --kind full -- pnpm check` with `TSL_CHECK_PROFILE=ci` (§7 exceptions (a) and (b), one run, the only one) → exit 0; 18196 tests, 0 unexpected, 3 known failures; vitest phase 1396 s with 8 workers; load 9.3 at the start, 44.7 at the highest reading, 12.9 at the end. The box stays open: deferred to §9 step 5.
- Gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs --touches-diff T-P6-115` 0; the seven affected test files (heavy-queue, check-slots, check-plan, run-check, run-check-known-failures, pipe-12-lean-scripts, vitest-projects) → exit 0, 354 passed. No package is touched, so no package suite was run alone.
- Worker measurement (instruction 4): the whole vitest phase (`run-check --vitest-only`), one run per count, on `main` 602b0a331 plus the wider clamp. Wall / mean load / peak memory / unexpected failures: 4 → 1886 s / 21.7 / 18.8 GiB / 0; 8 → 1700 s / 25.8 / 20.2 GiB / 0; 12 → 1557 s / 28.4 / 31.7 GiB / 0; 16 → 1367 s / 22.4 / 51.7 GiB / 2 (`name-capture`, `scale-sweep`). The machine was not quiet, and my own mutation runs ran beside the first one, so 8 is the conservative choice.
- Tree: acca760b5e96c0120c90b2c0e905bd4d49cc455a (the tree of the full check, before this entry); base bf8a5eb7a
- Baseline-only: yes
- Probes: 46 mutants applied by hand, each run against `tests/heavy-queue.test.ts`. 43 were killed at once; three survived (the second look under the gate, the token of a dead run, the unknown kind) and got a test, then were killed. Mutation → killing test:
  - each limit of `nextInQueue`, the hold-back rule, the overtaking rule, the train order → "which run is next" and "beside a live full check …"
  - no second look under the gate → "a run that waited at the gate looks again …"
  - load guard removed, `<` for `<=`, NaN let through; settle removed, in the module and in heavy.mjs → "the load guard"
  - tickets not reaped, unreadable ticket kept in the queue → "the ticket of a killed waiter …"
  - group ignored, group start ignored, zombie counted alive, no watchdog, no KILL, group not recorded → "a killed agent does not block the queue"
  - directory under `TMPDIR`, relative `XDG_STATE_HOME` → "the default directory does not follow TMPDIR …"; guard knobs read for the shared queue → "the guard cannot be changed …"
  - signal sent to the leader only, SIGHUP not passed on, waiter not stopped, signal death turned into an exit code, slot kept after a failed start → "the command's result", "a waiter that is told to stop …"
  - either nested refusal, held slot ignored by run-check, suite slot accepted for a full check, full check on a plain slot, worker caps removed → "heavy.mjs and run-check.mjs", "vitest workers of an admitted run"
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: the table in `scripts/check-steps/README.md`, "The heavy-run queue"
- Deviations:
  1. The measurement ran the vitest phase, not four whole checks: it is the only phase the worker count changes.
  2. A bare `pnpm check` obeys the limits but not the load guard, so that CI and the owner's own runs cannot hang on load; PROTOCOL makes agents use `heavy.mjs`.
- Open: a worktree whose branch predates this change still uses the old per-`TMPDIR` slot inside its own `pnpm check`; the queue counts it only when it is started through the primary checkout's `heavy.mjs` (PROTOCOL §14 says so). A waiter suspended with SIGSTOP at the head of the queue holds it; `--status` shows it. `packages/front/test/lower-panic.test.ts` takes about 800 s and bounds the vitest phase (T-P6-119).
- Next: the diff matches §7 (a) and (b), so §9 step 5 makes it a solo merge.

### 2026-12-23T21:26Z · wf138-rev-T-P6-115 · review → in-progress
- Did: review of a329a63f6 (base bf8a5eb7a, `main` unmoved). Verdict: **changes requested**. The design, the docs and the scope are accepted; one defect frees the slot of a live run, and two guards have no test.
- Findings:
  - [ ] **F1 (defect, blocking): the slot of a live run is reaped by a process with another `TZ` or locale.** `processStart` (`scripts/lib/check-slots.mjs`) and the `groupStart` read in `scripts/heavy.mjs` compare the text of `ps -o lstart=`, which `ps` prints in the time zone and locale of the caller. The text differs, so `ownerProvablyDead` is true for the live pid and for its live group. Reproduced with a private `TSL_SLOT_DIR` while `heavy.mjs --kind full -- sleep 25` ran: `TZ=UTC node scripts/heavy.mjs --status` printed an empty queue and had deleted `slot-full-0`; then `TZ=UTC node scripts/heavy.mjs --kind full -- …` started a second full check after 0 s, with the first one alive. `LC_ALL=fr_FR.UTF-8 … --status` deletes the slot too. The comparison is older than this task, but the directory is now shared by all shells of the machine, so one such call breaks "one full check at a time" for everybody (zone tests are routine here). Fix: run these `ps` calls with `LC_ALL=C` and `TZ=UTC` in their environment, from one exported helper instead of the copy in `heavy.mjs`. I tried it (reverted): both probes then keep the slot. Add a test: a live run, then `--status` and a second `full` run with another `TZ`; the slot stays and the second run waits. A test with a locale alone depends on installed locales, so `TZ` is the one to use.
  - [ ] **F2 (missing test): the worker clamp of `vitest.config.ts`.** Mutant `Math.min(16, …)` → `Math.min(6, …)` survives `tests/heavy-queue.test.ts` and `tests/check-slots.test.ts`; with it an admitted full check runs 6 workers while `heavy.mjs` reports 8. Add a test that the config gives `testWorkers("full", 32)` workers for that `TSL_VITEST_WORKERS`.
  - [ ] **F3 (missing test): the settle time with more than one live run.** Mutant `Math.max(0, ...live.map(…admittedAt…))` → `Math.min(...live.map(…))` survives: every settle test has one live run. Add an older live run beside a fresh one; the next run must wait for the fresh one.
- Acceptance:
  - `npx vitest run` of heavy-queue, check-slots, check-plan, vitest-projects, run-check, run-check-known-failures, pipe-12-lean-scripts → exit 0, 354 passed (load 9.9)
  - `node scripts/check-plan.mjs` → exit 0; `--touches-diff T-P6-115` → exit 0; tracker diff empty
  - `TSL_CHECK_PROFILE=ci pnpm check` → not run (§9: only when approving)
- Gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0
- Tree: a634a4c25c92e7f2e9ec6148a15eafdbc278d711; base bf8a5eb7a
- Baseline-only: not judged (no full run)
- Probes: 15 own mutants against heavy-queue and check-slots: 11 killed, 4 survived. F2 and F3 are two of them. The other two need no test: the watchdog sends TERM to the leader only (KILL still ends the group after 10 s), and the watchdog is not stopped after a normal exit (it then signals a group that has already ended).
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations: 1 and 2 of the implementer accepted. The older-branch rule and the SIGSTOP waiter (its Open list) accepted.
- Open: four `heavy.mjs` processes of this worktree still run since 19:56 to 20:03 CET with slot directories `/tmp/tsl-heavy-test-*` (pids 3455317, 3512970, 3588365, 3778569, one process group). They look like leftovers of the implementer's mutation runs; I did not start them and left them. The implementer ends them. They are in no shared queue.
- Next: fix F1 to F3. §7 (a) and (b) still apply, so the next review runs the full check once and merges solo.

### 2026-12-23T21:33Z · wf138-impl-T-P6-115 · in-progress → review
- Did: the three findings of the review of 2026-12-23T21:26Z.
  - **F1:** `processStart` (`scripts/lib/check-slots.mjs`) is exported and runs `ps` with `LC_ALL=C` and `TZ=UTC`; `scripts/heavy.mjs` uses it instead of its own copy. Three tests: a live run started in one zone keeps its slot under `--status` from another zone and a second full run from there waits; the same for the command group of a killed run; `ps` gets the fixed locale and zone (with a stand-in `ps`, so no installed locale is needed).
  - **F2:** a test loads `vitest.config.ts` with `TSL_VITEST_WORKERS` = `testWorkers("full", 32)` and reads the worker count of each project.
  - **F3:** a test with an older and a fresh live run, in both orders: the next run waits for the fresh one, and starts when both are old.
  - `tests/check-slots.test.ts`: its own `ps` helper read the start time in the caller's zone, so it no longer matches the record; it uses `processStart`. Touches amended on `main` first (§6 step 3, plan commit c45549718; no active task held the file).
- Acceptance:
  - `npx vitest run` of heavy-queue, check-slots, check-plan, vitest-projects, run-check, run-check-known-failures, pipe-12-lean-scripts → exit 0, 359 passed (354 before, 5 new)
  - `TZ=America/New_York npx vitest run tests/heavy-queue.test.ts tests/check-slots.test.ts` → exit 0, 50 passed
  - `node scripts/check-plan.mjs` → exit 0
  - `TSL_CHECK_PROFILE=ci pnpm check` → deferred to §9 step 5; not run on this tree (Deviations 1)
- Gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs --touches-diff T-P6-115` 0
- Reproduction of F1, repeated with a private `TSL_SLOT_DIR` and a live `--kind full -- sleep 12`: `TZ=UTC … --status` and `LC_ALL=fr_FR.UTF-8 … --status` both list `slot-full-0`; `TZ=UTC … --kind full -- true` started after 11 s, when the first run had ended.
- Tree: e6ccc7f70c858ee95d315965a11b5ec79e9bd9e1 (before this entry); base c45549718
- Baseline-only: not judged (no full run on this tree)
- Probes: 9 mutants by hand against heavy-queue and check-slots, 9 killed. Mutation → killing test:
  - no `TZ`; the caller's whole environment → "a live run keeps its slot …", "the command group of a killed run …", "ps gets a fixed locale and zone …"
  - no `LC_ALL` → "ps gets a fixed locale and zone …"
  - `groupStart` from a plain `ps`; `groupStart` not recorded → "the command group of a killed run …"
  - `Math.min(16, …)` → `Math.min(6, …)` in `vitest.config.ts` → "vitest.config.ts runs the count …"
  - settle time from the oldest start, from the first run only, from the last run only → "with several live runs, the latest start counts"
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this entry
- Deviations:
  1. No second full check: §7 allows one only to confirm the fix of a failure the first one found, and the first one was green. The reviewer's solo run covers this tree.
- Open: the four `heavy.mjs` processes named in the review (pids 3455317, 3512970, 3588365, 3778569) still run. This session did not start them, so it did not stop them; the owner can end them. They use private slot directories and hold no place in the shared queue. The mutation runs of this entry left no process behind.
- Next: §7 (a) and (b) still apply: one full check by the reviewer, then a solo merge.


### 2026-12-24T00:20Z · wf138-rev-T-P6-115 · review → in-progress
- Did: second review, of 78cafeb60, rebased to 1ba7eea29 on `main` afb2d5305 for the full check. Verdict: **changes requested**. F1 to F3 are fixed. The full check is red, and one branch of the queue has no test.
- Findings:
  - [ ] **G1 (blocking): the full check exits 1**, so its acceptance line stays open. 18233 tests, 3 known failures and 3 unexpected ones, all of them timing, all in `packages/front`, which this branch does not change:
    - `receiver-mutation.test.ts` "refuses no corpus declaration with TSL-E313 …" (hook timeout, 30 s) and `record-field-accounting.test.ts` "accounts for every field of every interface in fixtures/apps" (test timeout, 30 s): each passes alone. Load flakes: highest load read during the check 56.6, load 10.1 and 9.7 at the reruns.
    - `scale-sweep.test.ts` "10,000 interfaces, each with an object literal …" (host 7.86, bound 6): it **failed again alone** (6.31; load 9.3 at the start, 16.3 at the end), so §7 makes it a finding, not a flake. Filed as T-P6-122, with all the measurements. It is not caused by the 8 workers: see Probes.
    - Nothing to change here for G1. The next review runs the full check again. If `scale-sweep` is again the only unexpected failure, that reviewer or the orchestrator decides whether this task waits for T-P6-122.
  - [ ] **G2 (missing test, §7): a command group whose leader has ended.** In `groupAlive`, `return current === null || typeof start !== "string" || current === start` → `return current !== null && current === start` survives heavy-queue and check-slots. This is the usual state after `heavy.mjs` is killed: the leader dies of TERM and its children live on. With the mutant the slot is freed while they run. The code is right: with `sh -c "sleep 60 & sleep 1"` as the group and a dead owner, `ownerProvablyDead` is false after the leader's end and true once the group is gone. Add that as a test.
  - [ ] **G3 (small, same edit): `groupStart` of the wrong process.** `groupStart: processStart(running.pid)` → `processStart(process.pid)` in `heavy.mjs` survives, because both start in the same second in "the command group of a killed run keeps the slot too". Let that run wait in the queue for more than 1 s first.
- Acceptance:
  - `npx vitest run` of heavy-queue, check-slots, check-plan, vitest-projects, run-check, run-check-known-failures, pipe-12-lean-scripts → exit 0, 359 passed (load 61)
  - `TZ=America/New_York npx vitest run tests/heavy-queue.test.ts tests/check-slots.test.ts` → exit 0, 50 passed
  - `node scripts/check-plan.mjs` → exit 0
  - `node scripts/heavy.mjs --kind full -- env TSL_CHECK_PROFILE=ci pnpm check` → **exit 1** (G1); every step before vitest passed; vitest phase 1567 s with 8 workers; load 12.6 at the start
- Gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs --touches-diff T-P6-115` 0; tracker diff empty
- F1 repeated with a private `TSL_SLOT_DIR` and a live `--kind full -- sleep 12`: `--status` with `TZ=UTC`, with `LC_ALL=fr_FR.UTF-8` and with `TZ=Asia/Kolkata LC_TIME=fr_FR.UTF-8` keeps the slot; a second full run with `TZ=UTC` started after 11 s.
- Tree: b7694d232edaa748c38309b3eeeeb43ff92284c5 (the tree of the full check); base afb2d5305. After it the branch was rebased onto a `main` that differs by plan files only.
- Baseline-only: no
- Probes:
  - 13 own mutants against heavy-queue and check-slots: 10 killed, 3 survived. Two are G2 and G3. The third, `current !== null &&` removed from `processProvablyDead` (a failed `ps` would count as a dead owner), is a line older than this task; a test is welcome, not required.
  - Worker count, `packages/front` through `--kind full`, order 8, 4, 4, 8: 8 workers → 9742 passed twice (612 s and 888 s; mean load 24.9 and 50.4, highest 98.2); 4 workers → `scale-sweep` failed twice (605 s and 555 s; mean load 26.9 and 19.6). So 8 workers stay accepted. One pair each: this says nothing finer about speed.
- Regenerated artifacts: none listed (R4 not applicable)
- Flakes: the two timeouts of G1
- Deviations: 1 and 2 of the implementer accepted. 3: accepted. The four leftover `heavy.mjs` processes and their test shells still ran at 22:42 CET on 2026-12-23 and were gone at the end of this review; I did not stop them, so nothing is left to clean.
- Next: G2 and G3, then one full check by the reviewer and a solo merge (§7 (a) and (b)).

### 2026-12-24T00:21Z · wf138-impl-T-P6-115 · in-progress → review
- Did: G2 and G3 of the review of 2026-12-24T00:20Z. Only `tests/heavy-queue.test.ts` changed; the code is as reviewed.
  - **G1:** nothing to change here, as the review says; T-P6-122 holds `scale-sweep`. The full check is still red as far as this branch knows.
  - **G2:** new test "a command group whose leader has ended keeps the slot until its last member is gone". The group is `sh -c "sleep 600 & read _"` instead of the proposed `sleep 60 & sleep 1`: the test ends the leader itself, so its start time is always read before its end.
  - **G3:** "the command group of a killed run keeps the slot too" now holds the full slot for 1.5 s after the run is in the queue, and checks that `groupStart` differs from `procStart`.
  - The third survivor of the review (optional there): new test "an owner whose start time cannot be read counts as alive", with a stand-in `ps` that fails.
- Acceptance:
  - `npx vitest run` of heavy-queue, check-slots, check-plan, vitest-projects, run-check, run-check-known-failures, pipe-12-lean-scripts → exit 0, 361 passed (359 before, 2 new)
  - `TZ=America/New_York npx vitest run tests/heavy-queue.test.ts tests/check-slots.test.ts` → exit 0, 52 passed
  - `node scripts/check-plan.mjs` → exit 0
  - `TSL_CHECK_PROFILE=ci pnpm check` → deferred to §9 step 5; not run on this tree (Deviations 1)
- Gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs --touches-diff T-P6-115` 0. No package is touched.
- Tree: 9ea5760d0edf848b9d3bab8874f15018f3c444f2 (before this entry); base 31f049b9a
- Baseline-only: not judged (no full run on this tree)
- Probes: 4 mutants by hand against heavy-queue and check-slots, 4 killed. Mutation → killing test:
  - `groupAlive`: `return current !== null && current === start` → "a command group whose leader has ended …"
  - `groupAlive`: `return current !== null` → the same test, and "a slot whose owner is dead but whose command group still runs …"
  - `heavy.mjs`: `groupStart: processStart(process.pid)` → "the command group of a killed run keeps the slot too"
  - `processProvablyDead`: `current !== null &&` removed → "an owner whose start time cannot be read counts as alive"
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this entry
- Deviations:
  1. No full check: §7 allows the implementer a second one only to confirm the fix of a failure, and G1 has no fix in this task. Since the reviewer's full check only this test file and plan files changed.
- Open: G1, that is, whether this task waits for T-P6-122 if `scale-sweep` is again the only unexpected failure (reviewer or orchestrator).
- Next: §7 (a) and (b) still apply: one full check by the reviewer, then a solo merge.

### 2026-12-24T01:12Z · wf138-rev-T-P6-115 · review → done
- Did: third review, of e6cbda8cb (base 31f049b9a = `main`, unmoved; no rebase needed). Verdict: **approved**, `train: solo` (§7 exceptions (a) and (b)). G2 and G3 are fixed. For G1, the full check was run again: `scale-sweep` passed in it, so this task does not wait for T-P6-122.
- Acceptance:
  - `npx vitest run` of heavy-queue, check-slots, check-plan, vitest-projects, run-check, run-check-known-failures, pipe-12-lean-scripts → exit 0, 361 passed
  - `TZ=America/New_York npx vitest run tests/heavy-queue.test.ts tests/check-slots.test.ts` → exit 0, 52 passed
  - `node scripts/check-plan.mjs` → exit 0
  - `node scripts/heavy.mjs --kind full -- env TSL_CHECK_PROFILE=ci pnpm check`, once → **exit 1**, vitest the only step not ok. 18235 tests: 18227 passed, 8 failed, namely the 3 known `evaluate-decision.differential` tests and 5 load flakes; one more load flake is a hook timeout (Flakes). Accepted as green under §7 and §11 rule 10; the "exits 0" box is ticked on that reading, no run exited 0. vitest phase 1974 s with 8 workers.
- Gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs --touches-diff T-P6-115` 0; tracker diff empty. No package is touched.
- Tree: 0585869dcf9cf744125944868b1bc0e5cda5e454 (the tree of the full check, before this entry); base 31f049b9a
- Baseline-only: yes, apart from the load flakes below
- Probes: 9 mutants against heavy-queue and check-slots, 7 killed (G2, G3, the failing `ps`, a gone group counted alive, only the leader looked at, the inverted `TSL_CHECK_SLOT_HELD` test, reversed arrival order). 2 survived, accepted:
  - `typeof start !== "string" ||` removed from `groupAlive`. It matters only if the one `ps` call at the start of the command failed and a later one works; the code then keeps the slot, which is the safe side. A test is welcome, not required.
  - `RUN_KINDS.includes(owner.kind)` removed from `queue`: `acquireSlot` refuses an unknown kind, so no such ticket is written.
- Regenerated artifacts: none listed (R4 not applicable)
- Flakes: 1-minute load 10.7 at the start of the check, up to 127.5 while it ran (01:43 to 01:49 CET above 65). The queue cannot hold back load that starts later outside it. Each file rerun alone, whole, once → exit 0:
  - `packages/drt/test/run.test.ts`, hook of "Node-side observations against a fake oracle" (30 s timeout): 42 passed, load 12.4
  - `tests/mutation-runner-calibration.test.ts` "a job is admitted at the observed-k floor …" (30 s timeout): 16 passed, load 11.8
  - `tests/nightly-workflow.test.ts` "fails when the heartbeat confirms a different input hash …" (30 s timeout): 28 passed, load 11.9
  - `packages/cli/test/oracle-build.test.ts` "lake still running (ignores SIGTERM) when the bound fires …" (the fake lake had not written its pid file): 30 passed, load 11.9
  - `packages/drt/test/tsrunner.test.ts`, two F6 cases, "per-call: the exit does not touch the NEXT call …" and "a nested timer (20 ms then 20 ms) …" (no fault recorded yet): 131 passed, load 9.9
- Deviations: 1 and 2 of the implementer accepted; the `read _` form of the G2 test is better than the one proposed.
- Open: full checks still go red on tests with fixed time limits when load arrives from outside the queue (this review, the one before it, and wf136-train-4). T-P6-122 covers only `scale-sweep`.
