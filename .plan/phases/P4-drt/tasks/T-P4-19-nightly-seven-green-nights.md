---
id: T-P4-19
title: "Nightly record: 7 consecutive green nights recorded in the record page"
phase: P4
lane: drt
status: blocked
owner: wf55-impl-T-P4-19
claimed_at: 2026-12-12T15:37:24Z
size: M
priority: normal
depends_on: [T-P4-16, T-P2-100, T-P2-120, T-P2-136, T-P2-137, T-P2-154]
human_gate: H-16
touches:
  - ".reports/tsl/nightly/README.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
---

# T-P4-19 — Nightly record: 7 consecutive green nights recorded

> **Status:** `todo` · **Size:** M (mostly 7 nights of calendar time) · **Lane:** drt · **Priority:** normal
> **Depends on:** [T-P4-16](T-P4-16-nightly-record.md) (the runner heartbeat the liveness step accepts), [T-P2-100](../../P2-translator/tasks/T-P2-100-mutation-audit-profile.md) (translate attestable), [T-P2-120](../../P2-translator/tasks/T-P2-120-front-mutation-dry-run-skip-list.md), [T-P2-136](../../P2-translator/tasks/T-P2-136-mutation-skip-list-template-titles.md) and [T-P2-137](../../P2-translator/tasks/T-P2-137-scale-sweep-bound-under-instrumentation.md) (front's mutation run gets past its dry run, so front is attestable) · **Human gate:** [H-16](../../../DECISIONS-NEEDED.md) (the runner's systemd timer stays uninstalled until it is answered)
> **Unblocks:** [T-P7-01](../../P7-cutover/tasks/T-P7-01-cutover-readiness.md)

## Goal

`.reports/tsl/nightly/README.md` records 7 consecutive green nights of the scheduled `nightly` workflow (T-P4-08), one row per night, each with its run link.

## Why

Filed 2026-12-12 by wf50-impl-T-P4-16 (orchestrator decision on T-P4-16's review, taking the implementer's §10 recommendation, as T-P4-08 did for T-P4-16): the heartbeat of T-P4-16 only takes effect once it is on `main` (the runner and CI run `main`'s `scripts/mutation-runner.mjs` and `nightly.yml`), while T-P4-16 could merge only after 7 green nights. So T-P4-16 merges with the heartbeat, and its acceptance line "7 consecutive green runs recorded in `.reports/tsl/nightly/README.md`, each row with its run link" (T-P4-08's line, moved to T-P4-16 in plan commit b40824d7) moves here. Recording a night is task work on this task's branch, not a §11.9 plan-commit kind on `main` (T-P4-08 review F4).

A night is green only when `mutation-liveness` passes for the exit packages, so each needs an attestation on `origin`'s `mutation-ledger`. Since [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md) (2026-12-14) these are `tsir`, `translate` and front-core (a scoped front attestation over `.plan/mutation-scope.json#front-core`); front-rest is advisory and not in liveness. Liveness reads `EXIT_PACKAGES` once T-P2-154 lands (hence the dependency); before that the step still reads D-15's list. On 2026-12-12 the local ledger holds only `tsir` (da5c014bbfb4, 2026-12-11); front's committed run stops at its dry run (T-P2-120, which is blocked on T-P2-137; T-P2-136 is the skip-list check its fix needs); translate became attestable with T-P2-100. The runner (T-P2-101) must run on a schedule: its systemd `--user` timer is not installed, and the orchestrator keeps it so until H-16 (runner hardware) is answered. On 2026-12-12 the orchestrator pushed `main` and `mutation-ledger` to `origin` and the scheduled workflow is active on GitHub (H-10).

## Read first

- `.reports/tsl/nightly/README.md` (what a night runs, the preconditions, how to record a night) and `.github/workflows/nightly.yml` (the `record` job)
- T-P4-16's handoff log (the heartbeat, the preconditions it found on 2026-12-12) and T-P4-08's (deviations 3 and 4, findings F3 and F4)
- [DECISIONS-NEEDED H-10 and H-16](../../../DECISIONS-NEEDED.md); `scripts/mutation-runner.mjs` header (install, status, logs)

## Deliverables

- `.reports/tsl/nightly/README.md`: one row per night (the `record` job's printed row), oldest first, until 7 consecutive green nights are recorded; red nights are recorded with their cause.

## Instructions

1. Before the first night counts, confirm the preconditions and record them in the handoff: `main` and `mutation-ledger` on `origin` are current (the runner writes only the local branch; ask the orchestrator to push it after each new attestation, an agent never pushes), the runner is installed and active (after H-16), and the ledger attests `tsir`, `translate` and front-core (D-16) (`node -e` with `liveness()` of `scripts/mutation-runner.mjs`, or the `mutation-liveness` job log).
2. Each night, copy the `record` job's row into the record page on this task's branch (commit `T-P4-19: record night <date>`). A red night resets the count; record it with its cause and keep going. Never edit or remove a recorded row.
3. When 7 consecutive green rows exist, move to review.

## Acceptance criteria

- [ ] 7 consecutive green runs recorded in `.reports/tsl/nightly/README.md`, each row with its run link (T-P4-08's acceptance line, moved to T-P4-16, then here)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A night is green only when all four jobs succeed; a `skipped` canary or a liveness job that did not fetch the ledger is red.
- The ledger CI reads is `origin`'s: a fresh local attestation that was not pushed leaves the night red.

## Out of scope

- The heartbeat and the liveness logic (T-P4-16); the binding staleness bound (T-P2-108); runner hardware (H-16); pushing (the orchestrator's, H-10).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12 · wf50-impl-T-P4-16 · created
- Filed (PROTOCOL §6 step 5) on the orchestrator's decision on T-P4-16's review: T-P4-16 is split; its heartbeat goes to review now and its 7-night record line moves here. T-P7-01 depends_on += T-P4-19; the P4 README lists it.

### 2026-12-12 orchestrator: status mirrored to blocked on main

- Status claimed → blocked (owner kept); the branch is blocked (ff653a65f). Unblocking condition: T-P4-20 done, front and translate attested and pushed, then 7 consecutive green nights.

### 2026-12-14 · orchestrator · blocked → blocked (rescoped, D-16)
- [D-16](../../../../.tasks/decisions/D-16-mutation-gate-scope.md): a night is green when `mutation-liveness` passes for `EXIT_PACKAGES` (tsir, translate, front-core); front-rest is not in liveness. T-P2-154 (which changes `liveness()` to read `EXIT_PACKAGES`) added to depends_on. Status, owner and the H-16 gate field are left as they were.
