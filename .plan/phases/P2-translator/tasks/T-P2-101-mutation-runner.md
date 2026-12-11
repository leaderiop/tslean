---
id: T-P2-101
title: "Dedicated mutation runner: committed script and systemd --user unit that attests main package by package into the mutation-ledger branch"
phase: P2
lane: process
status: in-progress
owner: wf46-impl-T-P2-101
claimed_at: 2026-12-11T18:57:36Z
size: L
priority: normal
depends_on: [T-P2-96, T-P2-97, T-P2-98]
human_gate: null
touches:
  - "scripts/mutation-runner.mjs"
  - "scripts/mutation-runner/**"
  - "tests/mutation-runner.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-101 — Dedicated mutation runner

> **Status:** `todo` · **Size:** L · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clauses 2, 6 and 11. **§7 exception (a):** the diff touches `scripts/**` and the PROTOCOL, so this is a solo merge with the implementer's one full check. Hardware question: owner gate **H-16** (Open); until it is answered the runner runs on the shared machine under §14.

## Goal

A committed runner checks out a clean worktree at a pinned `main` commit and attests the packages one after another under the audit profile, at full scope via the seeded primitive, writing **only** to the `mutation-ledger` branch.

## Why

D-15: attestations are made by a committed runner in a clean dedicated worktree, never in an agent session (T-P2-72 showed a run of tens of hours cannot be waited on in one session). A runner that committed summaries to `main` or filed tasks itself would conflict with §5, §11.9 and the closed D-11 class, so it writes only to the ledger, and a red result becomes a filing request the orchestrator acts on under §5.

## Read first

- D-15 Decision 2, 6, 11, 12; PROTOCOL §5, §11.8, §11.9, §14; `scripts/mutation-ledger.mjs` (T-P2-96), `scripts/mutation-incremental.mjs` (T-P2-97), the timeout stage (T-P2-98).

## Deliverables

- `scripts/mutation-runner.mjs`: `git worktree add --detach` at the pinned commit in a runner-owned directory outside the primary checkout; `pnpm install --offline --frozen-lockfile`; for each package (tsir, front, translate) an audit-profile attestation (cold, or exactness-rule incremental from the previous attestation per T-P2-97), the timeout stage, `verify`, `publish` to `mutation-ledger`; worktree removed afterwards.
- `scripts/mutation-runner/tsl-mutation-runner.service` (and a `.timer` if continuous mode is timer-driven): a `systemd --user` unit with `Nice=` and `IOSchedulingClass=idle`; load-aware concurrency (backs off when the 1-minute load exceeds 24); install instructions in the script header.
- Filing requests: a red attestation (< 80) or a stale one appends a request (package, commit, score, survivors file) to the ledger; the runner never edits `main`, task files or trackers.
- `.plan/PROTOCOL.md` §14: the runner counts as one of the 8 agent slots while it runs. Run `npx vitest run tests/check-plan.test.ts` before that plan commit.

## Instructions

1. Build the runner around T-P2-96's API; it holds no `.git/tsl-main.lock` and never switches the primary checkout.
2. Make an end-to-end tsir attestation (tsir already measures fully), then verify it from `main` with check-step 66.
3. Document start, stop, status and log location in the script header.

## Acceptance criteria

- [ ] one end-to-end tsir attestation lands on the `mutation-ledger` branch, and the T-P2-96 check step verifies it from `main` — `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 66-mutation-attestation`
- [ ] the runner writes only to `mutation-ledger` (test: `main`'s ref, task files and trackers unchanged after a run)
- [ ] a red fixture result appends a filing request to the ledger — test
- [ ] load back-off and `nice`/`ionice` settings are present and tested (unit file parsed, back-off function tested)
- [ ] PROTOCOL §14 names the runner's slot; `npx vitest run tests/check-plan.test.ts` green
- [ ] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Out of scope

- Enforcement on merges and exits (T-P2-108); dedicated hardware (H-16, human); the nightly CI job (T-P4-08, now a liveness check only).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-101"; record D-15.
