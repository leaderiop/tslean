---
id: T-P2-156
title: "The mutation runner serves a job spool: narrowed cold survey jobs and guard-census jobs in the second §14 slot, so no agent starts Stryker (D-16)"
phase: P2
lane: process
status: done
owner: wf78-impl-T-P2-156
claimed_at: 2026-12-14T23:51:19Z
size: M
priority: critical-path
depends_on: [T-P2-96, T-P2-101, T-P4-26, T-P2-154]
human_gate: null
touches:
  - "scripts/mutation-runner.mjs"
  - "scripts/mutation-ledger.mjs"
  - "scripts/mutation-runner/**"
  - ".plan/mutation-jobs.json"
  - "tests/mutation-runner.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P2-156 — Mutation runner job spool

> **Status:** `todo` · **Size:** M · **Lane:** process · **Priority:** critical-path
> **Decision:** [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md) decision 3 (only the runner starts Stryker-class processes; 1 attestation slot + 1 job slot inside the §14 cap of 2). **§7 exception (a):** the diff touches `scripts/**`, so this is a solo merge with the implementer's one full check. Its landing ends the PROTOCOL §14 interim single agent-run allowance.

## Goal

`scripts/mutation-runner.mjs` executes requested **jobs** besides its attestations: narrowed cold **survey** jobs (profile `iterate`, cold and non-incremental, a named mutate scope, at a named commit) and **guard-census** jobs (the T-P2-155 set). Each job publishes a report on `mutation-ledger` marked **non-attestation**, with its sha256, so an area task cites the runner's report instead of starting Stryker itself.

## Why

D-16: on 2026-12-14 three Stryker-class processes were live against the §14 cap of 2, because agent runs counted only `exec stryker run` and missed the runner's `mutation-ledger.mjs --worker`. Making the runner the only starter removes that race and lets the runner hold the load guard for every run. Area tasks (T-P2-124, T-P2-134, T-P2-135, T-P2-146, T-P2-150 to T-P2-153), T-P2-66's early-warning survey and T-P2-155's census all need this.

## Read first

- D-16 decision 3 and the Transition section; PROTOCOL §14 (mutation runs, the dedicated runner).
- `scripts/mutation-runner.mjs` (`waitForSlot`, `STRYKER_CAP`, the stage loop, filing requests, `status`); `scripts/mutation-ledger.mjs` (`publish`, manifest fields, the seeded primitive); `scripts/mutation-enumerate.mjs` (`--mutate`, `--timing`).
- A front area task (for example T-P2-153) for what a survey must report: head commit, command, standard and strict scores, counts, timeout split, the byte-equality and enumeration checks, the report sha256.

## Deliverables

1. A job request format and queue: a committed spool file (`.plan/mutation-jobs.json`, appended by §5-locked plan commits) **or** a filing request on the ledger, whichever keeps agents off `main`'s code paths; document the choice in the runner header. A job names: kind (`survey` | `guard-census`), package, mutate scope (paths), commit (any commit in the shared object store, for example an area branch head), requester task id, and a stop line in machine-h.
2. Survey execution: enumerate at the commit narrowed to the scope, project the cost from covering-test time, stop and publish a "projection above the stop line" record if above it; otherwise run cold, check byte-equality of sources and test files against the commit and the mutant set against the enumeration, compute the strict full-denominator score (`fullDenominatorScore`), and publish the gzipped report plus a manifest marked `attestation: false`, `kind: survey`, with its sha256.
3. Guard-census execution hook: run a given mutant set through the seeded primitive at full scope at a commit, publishing a `kind: guard-census` record (selection is T-P2-155's).
4. Scheduling: one slot for attestations and one for jobs, inside the §14 cap of 2, with the load-24 back-off; the runner's own slot count sums `pgrep -fc 'exec stryker run'` and `pgrep -fc 'mutation-(ledger|enumerate)\.mjs --worker'`. Jobs run in request order; an attestation never waits behind a job for its own slot.
5. `node scripts/mutation-runner.mjs status` lists queued, running and finished jobs with report sha256.

## Instructions

1. Tests first, with fake process counters, fake enumerations and fixture reports; never run Stryker in tests or in this session.
2. Never stop, restart or edit the live `tsl-mutation-runner` unit or `~/.local/state/tsl-mutation-runner`; the orchestrator restarts it after the merge.
3. The runner still never takes `.git/tsl-main.lock` and never writes `main` (D-15 decision 6).

## Acceptance criteria

- [x] tests show the job slot and the attestation slot are independent and their sum never exceeds 2 under the combined `pgrep` count, and that a job waits at load > 24 — `npx vitest run tests/mutation-runner.test.ts`
- [x] tests show a survey above its stop line publishes a projection record and starts no run, and a survey report is marked non-attestation and is rejected by the attestation verifier
- [ ] one real survey job for a front-core area runs end to end on the runner after the merge (orchestrator-scheduled), and an area task's handoff cites its report sha256 (recorded in this task's handoff by the orchestrator; it does not block the merge)
- [x] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's, or the merge train §9.1)

## Pitfalls

- A survey is progress evidence only (D-15 decision 1): it is never an attestation and never counts toward step 66/67.
- A survey at a branch head needs that commit reachable from the runner's worktree (same repository object store); do not fetch from or push to `origin`.
- Do not let jobs starve attestations: tsir, translate and front-core freshness bind exits.

## Out of scope

- The census selector (T-P2-155); the scope and step-67 changes (T-P2-154); any CI job (owner, 2026-12-13: no mutation on CI).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-14 · orchestrator · created
- 2026-12-14 orchestrator: filed (D-16).

### 2026-12-15T01:50Z · wf78-impl-T-P2-156 · in-progress → review
- Did: claimed (plan commit 2732c4162), worktree ../tsl-T-P2-156. `scripts/mutation-runner.mjs`: the job spool. Request format = a committed spool `.plan/mutation-jobs.json` (`tsl-mutation-jobs/1`, appended only by §5-locked plan commits; the runner reads it at refs/heads/main and never writes `main`; choice and reasons in the runner header). A job names id, kind (`survey` | `guard-census`), package, commit (any commit in the object store; never fetched), requester, stopLine (machine-h); survey adds `scope` (plain `packages/<pkg>/src/….ts` paths), census adds `mutants` and `seed` (ledger report dirs at the same commit). New command `jobs` (new units `scripts/mutation-runner/tsl-mutation-jobs.{service,timer}`) under its own lock `<state>/jobs.lock`, worktrees in `<state>/job-worktrees/<id>` (apart from the attestation run's `worktrees/`, which `run` clears). Survey: narrowed enumeration with `timing`, `costProjection` (covering-test netTime x SURVEY_COST_FACTOR 2 / 3.6e6), projection record and no run above the stop line, else one cold iterate run mutating exactly the scope (new `MUTATE_ENV` = `TSL_LEDGER_MUTATE` in `mutation-ledger.mjs`, exclusive with the attestation scope, stripped from the caller's shell by `workerEnv`), byte-equality of sources and test files, scope and mutant-set checks, `fullDenominatorScore`. Guard census: enumeration (targets must exist), projection of the targets' share, seeded primitive over the merged seed at full scope with ignoreStatic off (audit/C), per-target outcome (detected = Killed not flaky-only, or Hit-limit Timeout), un-re-run targets fail. Every job publishes `jobs/<id>/manifest.json` (`tsl-mutation-job/1`, `attestation: false`, outcome, score/census, reportSha256, evidenceSha256) + `report.json.gz` + `evidence.json.gz`; refused/failed/above-stop-line jobs are records too; an unwritable record leaves the job queued (`unpublished`, exit 1). Slots: `strykerRunsByOwner` classifies Stryker runs by the lock-holder pid above them (sum = the combined pgrep count); `slotAdmits` gives the attestation run one slot (never waits for a job) and the job run the other (needs job and other-agent runs below cap-1); `waitForSlot` takes `kind`; runOnce forces kind attestation, executeJob kind job; load-24 back-off unchanged. `status` lists the job lock and every spool job queued / running / outcome with report sha256. `mutation-ledger.mjs`: `verify` refuses `attestation: false` or a job kind at the format clause (so `publish` never stores one); `publish` and the runner's `commitToLedger` rebuild on a moved head after a lost compare-and-swap (at most LEDGER_CAS_ATTEMPTS = 5; an unmoved ref throws at once), since two runner processes now write the ledger. `tests/mutation-runner.test.ts`: new describe (25 tests, all Stryker stages faked; the file's existing beforeAll still runs its fixture Stryker as before).
- Acceptance:
  - [x] slots independent, sum <= 2 under the combined count, job waits at load > 24: `npx vitest run tests/mutation-runner.test.ts` exit 0, 91 passed (tests "classifies the runs by the lock holder…", "an attestation never waits behind a job…" (exhaustive over attestation/job/other counts), "a job waits at load above 24…", "runJobs waits for the job slot…", "runOnce's stages wait in the attestation slot…")
  - [x] survey above stop line publishes a projection record and starts no run; survey report non-attestation and rejected by the verifier: same command (tests "a survey above its stop line…", "a survey runs cold over exactly its scope… and the attestation verifier refuses it": `verify` refused with `format: a survey record is not an attestation`, `publish` throws, `readAttestation` integrity failure, `latestAttestations` empty)
  - [ ] one real survey job end to end after the merge: orchestrator's, post-merge (does not block the merge); the orchestrator reloads the units (`ln -sf … tsl-mutation-jobs.{service,timer}`, `systemctl --user daemon-reload && systemctl --user enable --now tsl-mutation-jobs.timer`, header of scripts/mutation-runner.mjs) and appends a job to `.plan/mutation-jobs.json` by plan commit
  - [ ] `pnpm check` exits 0: §7 exception (a) implementer run: `pnpm check` exit 0 (run 2, tree da6687e6ea1b0de26d102e73ca0d3328151229cc; vitest 3 failed | 16493 passed, the 3 = known evaluate-decision.differential KNOWN-FAILURE; all 96 steps ok, `run-check: all steps passed`); the reviewer's run is §9's. Run 1 failed (105 files, 333 tests): my new CLI test called `main(["jobs", …])`, which sets `process.env.TMPDIR` to the test's state dir, removed afterwards, so later files in the same worker hit ENOENT in mkdtemp; fixed in 73c4563d3 (the test restores TMPDIR and asserts main set it) and run 2 confirms the fix (the one confirming re-run §7 allows).
  - cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (`front hygiene: ok`); `node scripts/check-plan.mjs` exit 0 (707 tasks valid)
  - pre-review gate: `npx vitest run tests/mutation-runner.test.ts tests/mutation-scope.test.ts tests/mutation-incremental.test.ts tests/nightly-workflow.test.ts tests/mutation-gate.test.ts tests/mutation-timeouts.test.ts tests/mutation-ledger.test.ts tests/run-check.test.ts` exit 0, 8 files, 356 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` exit 0 for 65-mutation, 66-mutation-attestation, 67-mutation-policy, 68-test-time-budget, 10-plan-lint (no package under packages/ changed)
- Tree: da6687e6ea1b0de26d102e73ca0d3328151229cc (HEAD 73c4563d3 before this entry); base main 2732c4162
- Baseline-only: yes
- Probes (implementer mutations, each applied, `npx vitest run tests/mutation-runner.test.ts -t T-P2-156` run, reverted; driver in the private scratch dir): 55 mutations (M1-M54, M8b), 55 killed, 0 survivors (M2, M7, M47, M54 survived the first pass and got the tests named below). mutation -> killing test:
  M1 job reservation (`job+other < cap-1`) removed -> "an attestation never waits behind a job…"; M2 job own-slot check removed -> same (cap 3 assertion); M3 attestation own-slot check -> same; M4 total-cap check -> same; M5 owner ancestry -> "classifies the runs by the lock holder…"; M6 waitForSlot ignores kind -> "runJobs waits for the job slot…" (test timeout); M7 runOnce kind not forced / M8 runOnce kind job -> "runOnce's stages wait in the attestation slot…"; M8b executeJob kind dropped -> "runJobs waits…" (timeout); M9 stop line `>` to `>=` -> "a survey above its stop line…" (at-the-line case); M10 extra / M11 missing mutant-set checks, M12 dry run, M13 incremental, M14 scope, M15 source, M16 test-file byte-equality -> "a survey whose run is not byte-equal…"; M17 census unknown target, M18 un-re-run target, M21 seed commit, M22 seed without report -> "refuses a census whose mutants…"; M19 flaky-only kill counted, M20 any Timeout detected -> "runs the census mutants…"; M23 spool problem ignored, M24 unknown commit, M38 requester, M46 absent scope file, M47 kind unchecked -> "refuses a job the spool names wrongly…"; M25 recorded jobs re-run, M26 push without records, M29/M30 verify refusal halves, M52 survey env without MUTATE_ENV, M53 worktree not removed, M54 job worktrees under `worktrees/` -> "a survey runs cold over exactly its scope…"; M27 record not immutable, M33/M34/M35 commitToLedger retry (none / unmoved ref retried / unbounded) -> "a ledger write that loses its compare-and-swap…" (M35 by timeout); M28 publish failure uncaught -> "a job whose record cannot be written…"; M31/M32 ledger publish retry (none / unmoved ref retried) -> "an attestation publish that loses its compare-and-swap…"; M36 workerMutate exclusivity, M37 workerEnv keeps MUTATE_ENV -> "a worker's mutate…"; M39 stopLine, M40 scope glob, M41 seed dir, M42 duplicate mutants, M43 duplicate job ids, M48 commit format, M49 package -> "jobProblem and parseJobs"; M44 running shown queued -> "status lists queued, running and finished jobs…"; M45 unpublished exits 0 -> "the CLI runs the spool with `jobs`…"; M50 timing check, M51 census share -> "costProjection…".
- Regenerated artifacts: unchanged (none listed)
- Flakes: none (full check 2 green; run 1's failures were my test's TMPDIR leak, not flakes)
- Evidence: commits b44ce2d38, 73c4563d3; full check logs in the worktree's gitignored .tmp/full-check-1.log and .tmp/full-check.log
- Deviations: 1. `scripts/mutation-runner/**` now holds two new units (`tsl-mutation-jobs.service`, `.timer`), inside touches: the job slot must run beside a day-long attestation, so it is a second oneshot process, not a stage of `run` (accepted, it is the only way to keep "an attestation never waits behind a job" with a oneshot unit). 2. `verify` gained a refusal and `publish` a bounded CAS retry (touches: scripts/mutation-ledger.mjs), because a second ledger writer could otherwise make a day-long attestation's publish fail. 3. A census also needs a `seed` (the seeded primitive re-runs targets against a full report at the commit); the job names it (attestation dirs or published job dirs).
- Open: PROTOCOL §14's interim single agent-run allowance ends when this lands (text says "until T-P2-156 lands"; not edited here, plan text). The live tsl-mutation-runner unit and state dir were not touched; the orchestrator installs and enables tsl-mutation-jobs.timer after the merge.
- Next: reviewer: solo merge (§7 exception (a), scripts/**); the first real survey job is the orchestrator's (acceptance 3).


### 2026-12-15T03:10Z · wf78-rev-T-P2-156 · review → in-progress (changes requested)
- Reviewed head 9da5a322d (base 2732c4162; main has since moved by plan commits and T-P2-148 only, none touching these files).
- §9.1: diff vs Deliverables / Out of scope / Pitfalls read; files all inside `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deviations 1-3 (second oneshot unit pair, verify refusal + bounded CAS retry, census `seed`) judged sound: each is inside touches and needed (two ledger writers; the seeded primitive needs a seed at the commit).
- §9.2 acceptance: `npx vitest run tests/mutation-runner.test.ts` → exit 0, 91 passed (acceptance 1 and 2 reproduce).
- §9.4 cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 (`front hygiene: ok`); `node scripts/check-plan.mjs` exit 0 (707 tasks valid; stale-tracker warning only, by design on a branch).
- §9.3 reviewer mutation probes (independent of the implementer list; each applied alone, `npx vitest run tests/mutation-runner.test.ts -t T-P2-156`, reverted): 20 run, 16 killed, 4 survived.
  - killed: R1 job slot `cap - 1` → `cap`; R2 verify refuses only by kind (not `attestation: false`); R3 test-file byte-equality dropped; R4 census cost not prorated; R5 `.d.ts` scope accepted; R7 census detected = not Survived; R8 `jobs` exit ignores a spool error; R9 job-record seed without report accepted; R10 extra mutants unchecked; R11 stopLine 0 accepted; R12 requester any string; R13 survey run not admitted; R15 attestation slot ignores its own run; R17 commitToLedger retries on the stale parent; R18 unknown commit not refused; R20 survey enumeration not admitted.
  - SURVIVED: R14 census seeded run not admitted (`const concurrency = await admit()` before the census run → `const concurrency = 4`); R19 census enumeration not admitted (the `await admit()` before the census enumeration removed); R6 `publish` retry bound `attempt >= LEDGER_CAS_ATTEMPTS` → `>` (6 attempts); R16 `strykerRunsByOwner` nearest owner → farthest owner (`slot ??= slotOf(parent)` → `slot = slotOf(parent) ?? slot`).
- Findings (fix, then the next review repeats §9 1-4 for the new diff and these probes):
  - [ ] F1 (blocking, §14 cap, Deliverable 4 "every Stryker stage first waits for the job slot"): nothing tests that a **guard-census** job waits for the job slot. Removing either `admit()` of the census path in `executeJob` (before `stages.enumerate(job.package, { root, timing: true })` and before `stages.seeded(...)`) keeps every test green (R19, R14), so a census could start its enumeration or its seeded Stryker run with the job slot taken or at load > 24 and no test would notice. Add a test like "runJobs waits for the job slot before the enumeration and before the run" for a guard-census job (a counter/load sequence that blocks each stage until the slot frees, asserting the wait order of both stages), and record R14/R19 as `mutation → killing test`.
  - [ ] F2 (minor): `publish`'s retry bound in scripts/mutation-ledger.mjs is untested at its limit (R6 survives: 6 attempts pass). The runner's `commitToLedger` bound is covered (implementer M35); add the same bounded case for `publish` (a `beforeSwap` that moves the ledger on every attempt must throw after exactly LEDGER_CAS_ATTEMPTS attempts).
  - [ ] F3 (nit, may be justified instead): R16 survives. A run is classified by its farthest rather than nearest owner with no failing test. On reachable inputs the two lock holders are separate systemd units, so neither is an ancestor of the other and the mutant is equivalent there; either add a nested-owner case to "classifies the runs by the lock holder…" or record the equivalence justification in the handoff.
  - [ ] F4 (nit): in scripts/mutation-ledger.mjs the new `LEDGER_CAS_ATTEMPTS` declaration was inserted between `casUpdateRef`'s JSDoc ("Moves `ref` to `next` only if…") and `casUpdateRef`, so that doc now sits above the constant's own doc comment, detached from its function; move the constant above the JSDoc.
- Note (not a finding): a ref-lock contention ("cannot lock ref … File exists") while the other writer is mid-update can see an unmoved head and throw at once instead of retrying; the window is milliseconds and the attestation run's failure is reported, so it is left to the implementer's judgement.
- Full check: not run (outcome is changes requested; §9 step 5 runs only on approval). baseline-only: n/a.

### 2026-12-15T03:10Z · wf78-impl-T-P2-156 · in-progress → review (fixes for wf78-rev-T-P2-156 F1-F4)
- Did (tests/mutation-runner.test.ts, scripts/mutation-ledger.mjs; inside touches):
  - [x] F1: new test "a guard-census job waits for the job slot before its enumeration and before its seeded run": a survey (the census seed) then a census in one `runJobs`; a load/counter sequence holds the census enumeration back once with the job slot taken (`job 1`) and the census seeded run once at load 26; the test asserts the exact event order (`load`, `job`, `sleep`, stage) of all four stages, that both sequences are consumed, and that the census run's concurrency is `concurrencyFor(20)` (1, not MAX_CONCURRENCY), so a fixed concurrency is caught too.
  - [x] F2: "an attestation publish that loses its compare-and-swap…" gained the bounded case: a `beforeSwap` that publishes a job record on every attempt makes `publish` throw (`cannot lock ref`) after exactly LEDGER_CAS_ATTEMPTS swaps, with no attestation file on the ledger.
  - [x] F3: test added instead of a justification: "classifies the runs by the lock holder…" gained a nested-owner table (runner `run` 500 → runner `jobs` 510 → worker 511): the worker counts for its nearest owner in both owner assignments.
  - [x] F4: `LEDGER_CAS_ATTEMPTS` moved above `casUpdateRef`'s JSDoc, which documents its function again (comment-only move, no logic change).
- Reviewer mutations re-applied (driver probe-fix.py in the private scratch dir; each applied alone, `npx vitest run tests/mutation-runner.test.ts -t T-P2-156`, reverted), mutation -> killing test:
  - R19 census enumeration `await admit()` removed -> "a guard-census job waits for the job slot before its enumeration and before its seeded run"
  - R14 census `const concurrency = await admit()` -> `const concurrency = 4` -> same test
  - R6 `attempt >= LEDGER_CAS_ATTEMPTS` -> `attempt > LEDGER_CAS_ATTEMPTS` in `publish` -> "an attestation publish that loses its compare-and-swap to a job record is rebuilt on the new head, not lost"
  - R16 `slot ??= slotOf(parent)` -> `slot = slotOf(parent) ?? slot` -> "classifies the runs by the lock holder above them; their sum is the combined pgrep count"
  - 4 applied, 4 killed, 0 survivors.
- Reviewer note (ref-lock contention seen as an unmoved head): left as is; the window is milliseconds, the throw is reported and the job stays queued / the attestation run reports its failure.
- Acceptance:
  - [x] acceptance 1 and 2: `npx vitest run tests/mutation-runner.test.ts` (in the gate below) exit 0, 92 passed (was 91: +1 census slot test; F2/F3 extend existing tests)
  - [ ] one real survey job end to end: orchestrator's, post-merge (unchanged)
  - [ ] `pnpm check` exits 0: not re-run. §7 exception (a) allows the implementer one full run plus one confirming run, both already used (run 2 exit 0, baseline-only, entry above); this round changes tests and one comment position in scripts/mutation-ledger.mjs only. Deferred to §9 step 5 (the reviewer's run).
  - cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` exit 0 (707 tasks valid; stale-tracker warning only, by design on a branch)
  - pre-review gate: `npx vitest run tests/mutation-runner.test.ts tests/mutation-scope.test.ts tests/mutation-incremental.test.ts tests/nightly-workflow.test.ts tests/mutation-gate.test.ts tests/mutation-timeouts.test.ts tests/mutation-ledger.test.ts tests/run-check.test.ts` exit 0, 8 files, 357 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation 66-mutation-attestation 67-mutation-policy 68-test-time-budget 10-plan-lint` exit 0 (`run-check: all steps passed`); no package under packages/ changed. Load at start 7.37.
- Baseline-only: n/a this round (no full run; previous implementer run: yes)
- Flakes: none
- Next: reviewer: repeat §9 1-4 on the new diff and probes R6/R14/R16/R19, then §9 step 5 (solo merge, §7 exception (a)).

### 2026-12-15T14:30Z · wf78-rev-T-P2-156 · review → done (approved, solo: §7 exception (a), scripts/**)
- Reviewed head db06e0de5 (fix round for F1-F4 of the entry above), then rebased onto main twice (573098b9b, then c4f3a4199); final branch tree before this entry: ea9164b67.
- §9.1: new diff since 984a50c05 read (tests/mutation-runner.test.ts +73, scripts/mutation-ledger.mjs comment-only move of `LEDGER_CAS_ATTEMPTS` above `casUpdateRef`'s JSDoc); whole branch diff still inside `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Implementer deviation "no full check this round" accepted: §7 exception (a) allows two implementer runs, both used; this round's only script change is a comment move, and the reviewer's full run below covers it.
- F1-F4 checked against the code: [x] F1 census slot-wait test asserts the exact load/job/sleep/stage order for both census stages and the census run's concurrency; [x] F2 publish throws after exactly LEDGER_CAS_ATTEMPTS lost swaps; [x] F3 nested-owner table (500 → 510 → 511) in both owner assignments; [x] F4 constant above the JSDoc.
- §9.2 acceptance: `npx vitest run tests/mutation-runner.test.ts` → exit 0, 92 passed (acceptance 1 and 2). Acceptance 3 (real survey job after the merge) stays the orchestrator's, post-merge, by its own text.
- §9.3 reviewer mutations (independent; each applied alone, `npx vitest run tests/mutation-runner.test.ts -t T-P2-156`, reverted; driver probe-r2.py in the reviewer's private scratch dir): 9 run, 9 killed, 0 survivors.
  - R6 publish bound `>=` → `>` → "an attestation publish that loses its compare-and-swap to a job record…"
  - R14 census `const concurrency = await admit()` → `= 4` → "a guard-census job waits for the job slot before its enumeration and before its seeded run"
  - R19 census enumeration `await admit()` removed → same census test
  - R16 nearest → farthest owner → "classifies the runs by the lock holder…"
  - N1 census admitted but concurrency fixed at 8 → census test
  - N2 publish bound one short (`>= LEDGER_CAS_ATTEMPTS - 1`) → publish CAS test
  - N3 publish never retries → publish CAS test
  - N4 a Stryker process that is itself an owner not classified (`let slot = null`) → "classifies the runs…"
  - N5 census enumeration admitted after the enumeration instead of before → census test
- §9.4 cheap gates (rebased tree): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` exit 0 (710 tasks valid; stale-tracker warning only, by design on a branch).
- Pre-merge gate (rebased on 573098b9b): `npx vitest run tests/mutation-runner.test.ts tests/mutation-scope.test.ts tests/mutation-incremental.test.ts tests/nightly-workflow.test.ts tests/mutation-gate.test.ts tests/mutation-timeouts.test.ts tests/mutation-ledger.test.ts tests/run-check.test.ts` exit 0, 8 files, 357 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 65-mutation 66-mutation-attestation 67-mutation-policy 68-test-time-budget 10-plan-lint` → `run-check: all steps passed`. No package under packages/ changed.
- R4: no regenerated artifact listed in touches; nothing to regenerate.
- Full gate (solo, §9 step 5, §7 exception (a)): `pnpm check` on tree d8d8e9d7b (branch rebased on 573098b9b), started detached, load at start 11.47 (peaked ~40 mid-run from other agents) → exit 0; vitest 1 file failed | 512 passed, 3 tests failed | 16554 passed, the 3 = the known evaluate-decision.differential KNOWN-FAILURE baseline; every check-step ok, `run-check: all steps passed`. This ticks acceptance 4.
- Main moved during the run (573098b9b → c4f3a4199: T-P6-09 in packages/front, packages/cli, vitest.config.ts, the generality census; plan commits). None touches this task's files or packages; re-ran what they can affect here on the re-rebased tree: `pnpm typecheck:packages` exit 0, `node scripts/check-plan.mjs` exit 0, `npx vitest run tests/mutation-runner.test.ts tests/mutation-ledger.test.ts tests/run-check.test.ts tests/vitest-projects.test.ts` exit 0, 4 files, 177 passed.
- baseline-only: yes
- Flakes: none.
- train: solo (§7 exception (a))
- Verdict: approved; status done; merge by the .tasks/README.md snippet from the primary checkout.
