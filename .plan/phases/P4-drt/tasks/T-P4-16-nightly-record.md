---
id: T-P4-16
title: "Nightly record: runner heartbeat in the liveness check, then 7 consecutive green nights recorded"
phase: P4
lane: drt
status: in-progress
owner: wf50-impl-T-P4-16
claimed_at: 2026-12-12T10:39:38Z
size: M
priority: normal
depends_on: [T-P4-08, T-P2-100]
human_gate: null
touches:
  - ".reports/tsl/nightly/README.md"
  - ".github/workflows/nightly.yml"
  - "tests/nightly-workflow.test.ts"
  - "scripts/mutation-runner.mjs"
  - "tests/mutation-runner.test.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
---

# T-P4-16 — Nightly record: runner heartbeat, then 7 consecutive green nights

> **Status:** `todo` · **Size:** M (plus 7 nights of calendar time) · **Lane:** drt · **Priority:** normal
> **Depends on:** [T-P4-08](T-P4-08-nightly-ci.md) (the workflow), [T-P2-100](../../P2-translator/tasks/T-P2-100-mutation-audit-profile.md) (translate attestable, so `mutation-liveness` can be green)
> **Unblocks:** [T-P7-01](../../P7-cutover/tasks/T-P7-01-cutover-readiness.md)

## Goal

The nightly workflow of T-P4-08 records 7 consecutive green nights in `.reports/tsl/nightly/README.md`, and its `mutation-liveness` job stays green while the T-P2-101 runner is alive but has nothing new to attest.

## Why

Filed 2026-12-12 by wf47-impl-T-P4-08 from the T-P4-08 review (wf47-rev-T-P4-08, findings F3 and F4). The T-P4-08 acceptance line "after H-10: 7 consecutive green runs recorded" cannot be met before T-P4-08 merges: it needs the merge, the push of `main` and of `mutation-ledger` to `origin` (CI reads `origin`; the runner writes only the local branch), front and translate attested (translate waits on T-P2-100), and then 7 nights of calendar time. PROTOCOL §7 lets a task reach review or done only with every box ticked, so the record moves here. Recording a night is a hand edit of the record page, which §11.9 does not list as a plan-commit kind on `main`; here it is task work on this task's branch, merged at the end (F4).

T-P4-08 deviation 3: the T-P2-101 runner posts no heartbeat, and the liveness check judges liveness by the age of the newest attestation only. A live runner whose `main` inputs have not changed for more than `STALE_DAYS` (7) attests nothing new, and every night turns red. That must be fixed before 7 consecutive green nights are possible.

## Read first

- `.github/workflows/nightly.yml` (the `mutation-liveness` and `record` jobs) and `.reports/tsl/nightly/README.md` (T-P4-08)
- T-P4-08's handoff log (deviations 3 and 4, review findings F3 and F4)
- `scripts/mutation-runner.mjs` (`staleRequest`, `attestedAt`, `STALE_DAYS`) and [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) decisions 11 and 12; T-P2-108 owns the binding staleness bound
- [DECISIONS-NEEDED H-10](../../../DECISIONS-NEEDED.md) (2026-12-03: the orchestrator pushes `main` and enables the scheduled workflow)

## Deliverables

- A runner heartbeat or skip record: when a run finds a package's inputs unchanged since its latest attestation (`attestedAt` hit), the runner records that on `mutation-ledger` (for example `heartbeat/<pkg>.json` with the date, `main`'s commit and the input hash of the attestation it confirms), through the same git plumbing as its other ledger writes. The liveness step accepts a package when its newest attestation **or** a heartbeat confirming that attestation's input hash is within the bound, and still fails on a missing ledger, a missing package and an unreadable date. Tests for both sides (runner unit tests; liveness against fixture ledgers with and without a heartbeat).
- `.reports/tsl/nightly/README.md`: one row per night (the `record` job's printed row), until 7 consecutive green nights are recorded.

## Instructions

1. Implement and test the heartbeat (`scripts/mutation-runner.mjs`, the liveness step of `nightly.yml`). This is §7 exception (a) (`scripts/**`): one implementer full check.
2. Ask the orchestrator to push `main` and `mutation-ledger` to `origin` and to enable the scheduled workflow (H-10, resolved: the orchestrator does it; an agent never pushes). Front, tsir and translate must be attested first.
3. Each night, copy the `record` job's row into the record page on this task's branch (commit `T-P4-16: record night <date>`). A red night resets the count; record it, with its cause, and keep going.
4. When 7 consecutive green rows exist, move to review.

## Acceptance criteria

- [ ] heartbeat tests: `npx vitest run tests/mutation-runner.test.ts tests/nightly-workflow.test.ts` → exit 0, including a fixture ledger whose newest attestation is older than the bound but confirmed by a fresh heartbeat (passes) and one whose heartbeat confirms a different input hash (fails)
- [ ] 7 consecutive green runs recorded in `.reports/tsl/nightly/README.md`, each row with its run link (T-P4-08's acceptance line, moved here)
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A heartbeat must confirm an input hash that has an attestation; a heartbeat alone (no attestation) is never liveness.
- The bound is `STALE_DAYS` until T-P2-108 binds one; never hard-code a second value.

## Out of scope

- The binding staleness bound and its enforcement on merges (T-P2-108); dedicated runner hardware (H-16).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12 · wf47-impl-T-P4-08 · created
- Filed (PROTOCOL §6 step 5) from the T-P4-08 review findings F3 (the 7-night record cannot be met before the merge) and F4 (recording a night is not a §11.9 plan-commit kind; the runner heartbeat of T-P4-08 deviation 3). T-P7-01 depends_on += T-P4-16. Note for the orchestrator: the DECISIONS-NEEDED H-10 resolution log (2026-12-03) says "the 7 consecutive green nights are still recorded by T-P4-08"; this filing moves that record to T-P4-16, T-P4-08's follow-up. The push and enabling stay the orchestrator's, as resolved.
