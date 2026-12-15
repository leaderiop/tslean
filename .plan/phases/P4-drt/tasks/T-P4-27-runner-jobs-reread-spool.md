---
id: T-P4-27
title: "The runner's jobs pass re-reads the spool at refs/heads/main before each job, so a withdrawn or retargeted job never runs"
phase: P4
lane: drt
status: done
owner: wf83-impl-T-P4-27
claimed_at: "2026-12-15T22:30:06+01:00"
size: S
priority: critical-path
depends_on: [T-P2-156]
human_gate: null
touches:
  - "scripts/mutation-runner.mjs"
  - "tests/mutation-runner.test.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
---

# T-P4-27 — The jobs pass re-reads the spool before each job

## Goal
`node scripts/mutation-runner.mjs jobs` reads `.plan/mutation-jobs.json` at `refs/heads/main` again before starting each job, so it runs the queue as it stands, not the snapshot taken when the pass began.

## Why
On 2026-12-15 the jobs pass started at 15:30 with the spool as it stood then and ran its jobs in order for hours. Meanwhile `25a57e021` withdrew `T-P2-146-survey-1` (superseded by `T-P2-146-survey-2` at the branch head), and `6b52904a2` retargeted `T-P2-124-survey-1` to a new commit. At 21:19 the pass still started the withdrawn job, about 140 machine-h of the single job slot spent on a stale commit. The orchestrator stopped `tsl-mutation-jobs.service` by hand at 22:29.

## Read first
- `scripts/mutation-runner.mjs`: the `jobs` command, `runJobs`, `parseJobs`, `jobProblem`, and the header comment about the spool (around lines 70–80).
- `tests/mutation-runner.test.ts`: the `runJobs` tests (T-P2-156).
- `.plan/phases/P2-translator/tasks/T-P2-156-mutation-runner-job-spool.md`.

## Deliverables
1. Before each job, `runJobs` re-pins `refs/heads/main` and re-reads the spool. The next job is the first one in request order that is in the current spool and has no published record. A job that was removed from the spool, or whose fields (commit, scope, stop line) changed after the pass began, runs only in its current form.
2. A job that is already running when it is withdrawn is not killed (out of scope); the log line names it.
3. Tests (fake git reads, no Stryker): (a) a job withdrawn between two jobs is skipped; (b) a retargeted job runs at its new commit; (c) a job appended during the pass runs in the same pass; (d) request order is unchanged otherwise.
4. The header comment states the re-read rule.

## Instructions
1. Never stop, restart or edit the live units or `~/.local/state/tsl-mutation-runner`; the orchestrator restarts them after the merge.
2. Never run Stryker in tests.

## Acceptance criteria
- [x] `npx vitest run tests/mutation-runner.test.ts` passes, including the four new tests (each fails on the current snapshot behaviour)
- [x] `pnpm check` exits 0 (reviewer §9 step 5; solo merge, `scripts/**`)

## Pitfalls
- Keep the attestation path, the slot accounting and the load guard unchanged.

## Out of scope
- Superseding rules between jobs of the same requester (the requester withdraws its own stale job).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-15 orchestrator: filed
- Filed after the jobs pass started the withdrawn `T-P2-146-survey-1` (see Why).

### 2026-12-15T23:40Z · wf83-impl-T-P4-27 · in-progress → review
- Did: `scripts/mutation-runner.mjs` `runJobs`: the pass re-pins refs/heads/main and re-reads the spool before every job after the first (`spoolNow`); the next job is the first in the current spool's request order with no ledger record that has not run in this pass (an `attempted` set: an unpublished job is retried next pass, never looped in this one). A job withdrawn or changed while it ran is not stopped; the log names it ("was withdrawn from … while it ran" / "was changed in … while it ran"). A re-pin that moved main logs "re-pinned … N job(s), M queued". A spool that stops parsing mid-pass ends the pass with `error` (records already written stay and are pushed; CLI exit 1 as for any `error`). Return shape unchanged (`commit` = first pin). Header comment and the `runJobs` JSDoc state the re-read rule. Attestation path, slot accounting and load guard untouched.
- Did: `tests/mutation-runner.test.ts`: new describe "T-P4-27" (5 tests, throwaway git repos, fake stages, no Stryker; a fake enumeration commits a new spool on main while a job runs): (a) withdrawn job skipped, no record; (b) retargeted job runs at its new commit and stop line; (c) appended job runs in the same pass; (d) request order unchanged, appended jobs after queued ones in their order, a second pass runs nothing recorded, a job withdrawn while it runs is published and logged; plus changed-while-running log, unpublished not retried in the pass, unreadable re-read ends the pass.
- Did (in touches, deviation 1): the existing "jobProblem and parseJobs" test asserted the committed spool `.plan/mutation-jobs.json` is empty; plan commits have filed jobs since (e.g. 6e07dad22, 055988bf4), so it failed on main. It now asserts the committed spool parses and no job in it has a jobProblem.
- Acceptance: `npx vitest run tests/mutation-runner.test.ts -t T-P4-27` on the pre-change runner (implementation stashed): 5 failed (each fails on the snapshot behaviour); with the change: 5 passed. `npx vitest run tests/mutation-runner.test.ts` exit 0 (97 passed, inside the full run below).
- Acceptance: `pnpm check` box left for the reviewer (deferred to §9 step 5); `pnpm check` (§7 exception (a), scripts/**; implementer's single full run, detached in the worktree) exit 0, "run-check: all steps passed"; Tests 3 failed | 16653 passed: the 3 known KNOWN-FAILURE evaluate-decision.differential tests only.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (720 tasks valid). No package and no generator input changed (no pre-review package suite or check-step applies beyond the full run).
- Tree: b175d31c33f83a916bc435c31e9ebe20b8cae6a8 (commit 9f20b3eed) for the full run; base eeba1baa5.
- Baseline-only: yes
- Probes (mutation → killing test): M1 drop `!attempted.has` → "a job changed while it runs … unpublished job is not retried …" (attempts 2 → loop; before the bound it hung, killed by timeout); M2 drop `!records.has` → "(d) …" (second pass) and the T-P2-156 survey test; M3 no re-read in the loop → all 5 T-P4-27 tests; M4 withdrawn log off → (d); M5 changed log off → "a job changed …"; M6 re-read error not handled → "a job changed … unreadable re-read ends the pass"; M7 re-pinned log off → (a); M8 first job from the unfiltered spool → (d). Survivors: none.
- Regenerated artifacts: unchanged.
- Flakes: none.
- Evidence: commit 9f20b3eed; full-check log in the worktree `.tmp/full-check.log` (scratch).
- Deviations: 1. the committed-spool assertion of the T-P2-156 test changed (above), inside touches; accepted by the implementer, reviewer to confirm.
- Open: the T-P2-156 test file's beforeAll runs small real Stryker runs over the demo fixture (pre-existing, not added here; the new tests use fake stages only).
- Next: solo merge (§7 exception (a)); the orchestrator restarts tsl-mutation-jobs after the merge (live units and ~/.local/state/tsl-mutation-runner untouched).

### 2026-12-16T01:10Z · wf83-rev-T-P4-27 · review → done
- Verdict: approved, train: solo (§7 exception (a): the diff touches `scripts/**`; the task's acceptance names the solo merge).
- Step 1 (diff): files changed vs main are the task file, `scripts/mutation-runner.mjs`, `tests/mutation-runner.test.ts`, all in `touches` on main (checked by hand; `check-plan.mjs` has no `--touches-diff` mode yet). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deliverables 1-4 met: `runJobs` re-pins and re-reads before each job after the first; next job = first in current request order with no record and not attempted in this pass; running job not stopped, withdrawn/changed logged; header comment and JSDoc state the rule. Attestation path (`runOnce`), `slotOf` and the load guard unchanged. No Stryker in the new tests (fake stages, throwaway repos).
- Deviation 1 confirmed: with main's `tests/mutation-runner.test.ts`, `npx vitest run tests/mutation-runner.test.ts -t 'jobProblem and parseJobs'` → 1 failed (`expected [ …(10) ] to deeply equal []`): the committed spool has 10 jobs. The replacement (parses, no job has a `jobProblem`) is accepted. Deviations 2 and 3: accepted (no findings existed; the pnpm check box is the reviewer's).
- Step 2 (acceptance): `npx vitest run tests/mutation-runner.test.ts` → exit 0, 97 passed. With main's `scripts/mutation-runner.mjs`: `-t T-P4-27` → 5 failed (each fails on the snapshot behaviour).
- Step 3 (reviewer mutations, `-t "T-P4-27|survey|jobs"`), 8/8 killed: R1 drop `attempted.add` → "a job changed while it runs … unpublished job is not retried …"; R2 re-read error breaks without `outcome.error` → same test; R3 changed-detection `false` → same test; R4 re-pin log condition inverted → (a); R5 next job = last of queue → (d) and "refuses a job the spool names wrongly …"; R6 re-read error ignored (continue with an empty spool) → "a job changed …"; R7 withdrawn log off → (d); R8 first pick ignores records only before the first job → (d) and "a survey runs cold …". Test probes: the pre-change runner fails all 5 new tests. Survivors: none. (One R1 rerun at load 38 ran the file's pre-existing beforeAll fixture Stryker runs above the load guard; noted, no effect on results.)
- Step 4 (cheap gates): `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (720 tasks valid; stale-tracker warning only, by design on a branch). No package, generator input or check-step input changed (no pre-review package suite applies beyond the full run).
- Step 5: rebased onto main 1541df812 (plan commits only since eeba1baa5, no conflict). R4: the task lists no regenerated artifacts; nothing to regenerate. `pnpm check` once, detached, started at load 23.29 (tree 9750191b41eed34eb13c575e70d0a29f41bdc7e9): exit 0, "run-check: all steps passed"; Tests 3 failed | 16653 passed (16656), the 3 failures are the known KNOWN-FAILURE `evaluate-decision.differential` tests only.
- Baseline-only: yes
- Flakes: none.
