---
id: T-P4-27
title: "The runner's jobs pass re-reads the spool at refs/heads/main before each job, so a withdrawn or retargeted job never runs"
phase: P4
lane: drt
status: in-progress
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
- [ ] `npx vitest run tests/mutation-runner.test.ts` passes, including the four new tests (each fails on the current snapshot behaviour)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5; solo merge, `scripts/**`)

## Pitfalls
- Keep the attestation path, the slot accounting and the load guard unchanged.

## Out of scope
- Superseding rules between jobs of the same requester (the requester withdraws its own stale job).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-15 orchestrator: filed
- Filed after the jobs pass started the withdrawn `T-P2-146-survey-1` (see Why).
