---
id: T-P4-22
title: "Make the GitHub `check` workflow green, with no mutation testing on CI (owner decision 2026-12-13)"
phase: P4
lane: drt
status: blocked
owner: wf62-impl-T-P4-22
claimed_at: 2026-12-13T05:25:56Z
size: M
priority: critical-path
depends_on: [T-P4-23]
human_gate: null
touches:
  - "scripts/run-check.mjs"
  - "scripts/check-steps/65-mutation.mjs"
  - "scripts/check-steps/68-test-time-budget.mjs"
  - "tests/run-check.test.ts"
  - "scripts/test-time-budgets.json"
  - "tests/test-time-budget.test.ts"
  - ".github/workflows/check.yml"
  - ".reports/tsl/ci/README.md"
  - "scripts/lib/check-profile.mjs"
  - "scripts/lib/line-cap.mjs"
  - "scripts/check-steps/README.md"
  - "vitest.config.ts"
  - "tests/mutation-ledger.test.ts"
kpis: [TSL-S3]
adrs: []
evidence: []
---

# T-P4-22 — Make the GitHub `check` workflow green, with no mutation testing on CI

> **Owner decision, 2026-12-13 (binding, supersedes the host-speed-factor design below where they differ):** "do not run mutation tests on ci". Mutation testing runs only on the owner's machine: the T-P2-101 runner (systemd timer, H-16 option 2) attests into `mutation-ledger`, and local `pnpm check` keeps every mutation step. GitHub Actions runs none of it.

## Goal
`pnpm check` passes on GitHub's `ubuntu-latest` runner for `main`, as it does on the development machine, without dropping, sampling, skipping or weakening any test or gate. Every failure cause found in the runs since CI was enabled is either fixed or recorded with evidence and its own task.

## Why
CI was enabled on 2026-12-03 (H-10 resolution; push and CI delegated by the owner). Every `check` run on `main` since then has concluded `failure` (25 of 25 as of 2026-12-13 06:30 CET, e.g. runs 49066650385, 49049596896, 49006469455). Locally every merge's full gate exits 0 apart from the 3 KNOWN-FAILURE tests, so `main` is only "green" on one machine, and the nightly record (T-P4-19) cannot be green while `check` is red.

Two failure kinds were seen by the orchestrator (a first look, not a complete census):
1. **Step 68 (`68-test-time-budget`, T-P2-104).** On the runner the 1-minute load stays at 3-4, below `loadReference`, so the load factor is 1.00, yet tests run 2-6x their budget: `lower-panic.test.ts` "panic: symbolAt" 116,966 ms against 40,522 allowed; `alias-chains.test.ts` "lens parity" 68,408 ms against 22,812; `scale-sweep.test.ts` 10,000 interfaces 59,250 ms against 20,020; `long-function-body.test.ts` 28,641 ms against 20,020. The budgets were derived on the development machine; the runner's cores are slower per test. The step has no term for host speed, only for load.
2. **Runs ending in `context canceled`** with no failing step named in `--log-failed` (e.g. 49017470493, 48997441780, 48970188702, 48852747329; the last one during `tsl-census --corpus generality: luxon@4262a38: extract exited 2`). Establish what cancels them (job or step timeout, runner resource limit, memory, a concurrency rule, an external network fetch) from the full logs (`gh run view <id> --log`).

## Scope after the owner decision
1. **No mutation testing on CI.** On GitHub Actions (`GITHUB_ACTIONS=true`, or an explicit profile the workflow sets, e.g. `TSL_CHECK_PROFILE=ci`), `pnpm check` runs no step and no test whose work is mutation testing or its cost control:
   - step 68 (`68-test-time-budget`, the per-test budgets of the mutation-run suites, T-P2-104) is skipped on CI and stays in local `pnpm check` unchanged; no host-speed factor is needed;
   - step 65's Stryker modes (`TSL_MUTATION=pr|nightly`) refuse to start on CI with a clear message; its seconds-long consistency check (no Stryker run) may stay;
   - audit every other step and every vitest file for anything that launches Stryker, a mutant run, a dry run or `mutation-enumerate` (e.g. tests that spawn `stryker run`): exclude those on CI too, list them in the report;
   - steps that only read and verify the `mutation-ledger` attestations (66, 67) run no mutation test; keep them unless the audit shows otherwise, and say what they do on a CI checkout without the ledger branch.
   - Each skip prints one line naming the step and "skipped on CI (owner decision 2026-12-13)", and run-check's summary counts skipped steps separately; locally nothing is skipped. A test proves both sides (CI profile skips exactly the listed set; local profile skips nothing).
   - The nightly workflow's `mutation-liveness` job only reads the ledger (it never runs Stryker): leave it.
2. **Every other failure cause** of the failed `check` runs (census below), the `context canceled` runs in particular, is fixed or filed.
3. The host-speed-factor deliverable and its acceptance line below are void (step 68 does not run on CI). Do not change step 68's judgement locally.

## Read first
- `scripts/check-steps/68-test-time-budget.mjs` (header: the budgets cannot be hand-raised; the load factor), `scripts/test-time-budgets.json`, `.reports/tsl/mutation-cost/`
- `.github/workflows/check.yml`
- `gh run list --workflow check.yml -L 30` and the full logs of each failed run
- PROTOCOL §11.10 (re-runs), §14

## Deliverables
- A census in `.reports/tsl/ci/README.md`: every failed `check` run on `main` since 2026-12-03, its failing step(s) or cancel cause, and what fixes it.
- Step 68 judges against the host it runs on, without raising the committed budgets: for example a host-speed factor measured in the same run from a fixed, committed calibration workload, relative to the reference recorded with the budgets, applied like the load factor (scaling up only, never below 1). The factor and its measurement are printed on every excess line. A real regression (a test that got slower relative to the calibration workload) must still fail on both hosts: show it with a planted slowdown.
- Whatever the census shows the `context canceled` runs need (a workflow change, a timeout, a cached external input, or a filed task when it is outside these touches).
- Tests for the new factor in `tests/test-time-budget.test.ts`.

## Instructions
1. Census first: read the full log of each failed run and classify it. Do not assume the two kinds above are the only ones.
2. Design the host-speed factor so that it cannot hide a regression on the development machine (factor 1 there within noise) and cannot be gamed by a slow calibration (the calibration workload is committed, deterministic, and of the same kind of work as the budgeted tests: TypeScript checker extraction).
3. Prove green on GitHub: push the branch (the orchestrator pushes when asked in the handoff; agents never push) or run the workflow on a pull request, and record the run ids. If you cannot get a remote run, say so and the orchestrator will push it.
4. Never drop, skip or sample a test or a gate, never edit `scripts/test-time-budgets.json` budgets by hand (the step re-derives them), never mark a test as a known failure to get green.

## Acceptance criteria
- [ ] `.reports/tsl/ci/README.md` classifies every failed `check` run on `main` since 2026-12-03
- [ ] On the CI profile `pnpm check` runs no mutation step or Stryker-launching test (the listed set is skipped with its line); on the local profile nothing is skipped — `npx vitest run tests/run-check.test.ts` → passes
- [ ] ~~Step 68 host factor~~ void by the owner decision of 2026-12-13
- [ ] A `check` workflow run on the merged commit (or on the branch head, rebased on `main`) concludes `success` — run id recorded
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- A factor computed from the whole suite's duration would hide a single slow test: compute it from the calibration workload only.
- The runner has 4 vCPUs and the step uses 4 workers; contention among workers is part of what the factor measures, so measure the calibration at the same worker count.

## Out of scope
- Changing the budgets' derivation from the mutation-cost profile (T-P2-104). The nightly workflow (T-P4-16/19), except where the census shows a shared cause.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-13 orchestrator: scope amended by owner decision, claim kept

- The owner said "do not run mutation tests on ci". Scope section added; the host-speed factor is void. The claim (owner wf62-impl-T-P4-22, worktree /home/yopu/Project/Perso/tsl-T-P4-22, branch at the claim commit, no work yet) is kept and resumed under the amended scope. touches gained scripts/run-check.mjs, scripts/check-steps/65-mutation.mjs and tests/run-check.test.ts.
