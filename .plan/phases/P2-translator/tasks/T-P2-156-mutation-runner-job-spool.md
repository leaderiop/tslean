---
id: T-P2-156
title: "The mutation runner serves a job spool: narrowed cold survey jobs and guard-census jobs in the second §14 slot, so no agent starts Stryker (D-16)"
phase: P2
lane: process
status: in-progress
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

- [ ] tests show the job slot and the attestation slot are independent and their sum never exceeds 2 under the combined `pgrep` count, and that a job waits at load > 24 — `npx vitest run tests/mutation-runner.test.ts`
- [ ] tests show a survey above its stop line publishes a projection record and starts no run, and a survey report is marked non-attestation and is rejected by the attestation verifier
- [ ] one real survey job for a front-core area runs end to end on the runner after the merge (orchestrator-scheduled), and an area task's handoff cites its report sha256 (recorded in this task's handoff by the orchestrator; it does not block the merge)
- [ ] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's, or the merge train §9.1)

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
