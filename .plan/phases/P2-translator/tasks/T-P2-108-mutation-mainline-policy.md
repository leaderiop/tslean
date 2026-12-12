---
id: T-P2-108
title: "Main-line mutation enforcement over the ledger: red-package admission rule, staleness bound, attested phase exits and releases"
phase: P2
lane: process
status: in-progress
owner: wf48-impl-T-P2-108
claimed_at: 2026-12-12T04:51:09Z
size: L
priority: normal
depends_on: [T-P2-96, T-P2-99, T-P2-101, T-P2-102]
human_gate: null
touches:
  - "scripts/check-steps/67-mutation-policy.mjs"
  - "scripts/mutation-policy.mjs"
  - "tests/mutation-gate.test.ts"
  - "tests/fixtures/mutation-policy/**"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-298
---

# T-P2-108 — Main-line mutation enforcement policy

> **Status:** `todo` · **Size:** L · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clauses 11 and 12. **§7 exception (a):** the diff touches `scripts/**`, so this is a solo merge with the implementer's one full check. Fallback: owner gate **H-16** (Open) if the projection does not fit the staleness target.

## Goal

Check steps over the `mutation-ledger` branch enforce: (a) the red-package admission rule, (b) the staleness bound, (c) audit attestations whose package input hash equals the exit commit's for phase exits and releases.

## Why

D-15 keeps the ≥ 80 claim true on `main` without deadlocking remediation: while a package is red, only its fix (or a provably harmless merge) gets in; a stale attestation is re-attested; an exit is valid only against an attestation of exactly its inputs. The panel rejected binding a 7-day bound before measuring feasibility (a full non-`ignoreStatic` translate run was about 150 machine-hours), and rejected blocking every merge into a red package.

## Read first

- D-15 Decision 11 and 12; T-P2-99's projection and T-P2-102's table; `scripts/mutation-ledger.mjs` and check-step 66 (T-P2-96); the runner's filing requests (T-P2-101).

## Deliverables

- `scripts/mutation-policy.mjs` and `scripts/check-steps/67-mutation-policy.mjs`:
  - (a) **red-package admission:** while a package's latest attestation is < 80, a merge touching its inputs passes only if it is the filed remediation task (or a task its handoff names as part of it), or its cold PR-mode run (T-P2-66) shows zero new survivors among the selected mutants **and** it neither removes nor modifies any test that the latest attestation's `killedBy` relies on. Only a new attestation restores green.
  - (b) **staleness:** the bound is set from the T-P2-99/T-P2-102 projection (target 7 days). If the projection does not fit, the step does not bind a bound; the handoff escalates to owner gate H-16 with the frozen-input exit procedure (an exit commit is valid when it equals an attested commit plus plan-only commits, so its package input hash equals the attestation's). A stale attestation produces a re-attestation filing request (the orchestrator files it under §5) and blocks phase exits. The bound is never loosened silently.
  - (c) **exits and releases:** T-P2-EXIT, every later phase exit and every release require an audit-profile attestation of tsir, front and translate whose package input hash equals the exit commit's (frozen-input procedure), checked mechanically against the ledger. A change to a workspace dependency's `src` marks every dependent's attestation stale.

## Acceptance criteria

- [ ] tests in `tests/mutation-gate.test.ts` for the red-admit, red-reject, stale and exit-hash cases — `npx vitest run tests/mutation-gate.test.ts`
- [ ] the handoff records the projection figures behind the chosen bound (or the H-16 escalation, with the figures that show it does not fit)
- [ ] `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 67-mutation-policy` exits 0 on the branch
- [ ] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Out of scope

- PR-mode selection itself (T-P2-66); the runner (T-P2-101); dedicated hardware (H-16).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-108"; record D-15.
