---
id: T-P2-100
title: "Audit profile: replace the IGNORE_STATIC table with an iterate/audit profile table (Phases A, B, C at one commit, full scope)"
phase: P2
lane: process
status: in-progress
owner: wf48-impl-T-P2-100
claimed_at: 2026-12-12T03:21:30Z
size: M
priority: normal
depends_on: [T-P2-99]
human_gate: null
touches:
  - "stryker.config.gate.mjs"
  - "stryker.config.mjs"
  - "scripts/check-steps/65-mutation.mjs"
  - "scripts/mutation-ledger.mjs"
  - "tests/mutation-gate.test.ts"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-296
---

# T-P2-100 — Audit profile

> **Status:** `in-progress` · **Size:** M · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clause 8. **§7 exception (a):** the diff touches `scripts/**` and the stryker configs, so this is a solo merge with the implementer's one full check. Reserve a CCR in the claim commit (DoD row 45).

## Goal

`IGNORE_STATIC` becomes a profile table with two entries: `iterate` (`ignoreStatic`, for work units only) and `audit` (the only profile the verifier accepts). Audit measures every mutant at one commit, at full scope, through the seeded primitive, in three phases.

## Why

D-15: `ignoreStatic` drops 573 only-static translate mutants and is not conservative for hybrids (runtime-only activation builds load-time state with the original code). The audit profile restores "nothing excluded" for the authoritative score without sampling.

## Read first

- D-15 Decision 8; T-P2-99's measurement table; `stryker.config.gate.mjs` (`IGNORE_STATIC`, `ignoreStaticFailures`, `consistencyFailures`); `scripts/mutation-ledger.mjs` (T-P2-96).

## Deliverables

- `stryker.config.gate.mjs`: `PROFILES = { iterate: {...}, audit: {...} }`; `consistencyFailures` covers the profile table (every measured package has a profile entry; unknown profiles rejected).
- `scripts/mutation-ledger.mjs`: the audit run = Phase A (the iterate run) + Phase B (exactly the only-static mutants, `ignoreStatic` off, full reload) + Phase C (every hybrid mutant Phase A reported Killed or Timeout, re-confirmed with full activation; Phase A survivors stay survivors), all at full scope at one commit, merged by key; the verifier rejects `iterate` reports as attestations.
- A CCR returning DoD row 45 to "nothing excluded" (`spec/process/definitions-of-done.md`, `spec/README.md` Change History).

## Instructions

1. Replace the table; keep T-P2-70's behaviour as `iterate`.
2. Implement Phases B and C on the T-P2-96 seeded primitive; the manifest records the phase of every result.
3. Tests first for the table and the verifier's profile check.

## Acceptance criteria

- [ ] tests in `tests/mutation-gate.test.ts` cover the profile table, the three phases' merge, and the verifier's rejection of an `iterate` report — `npx vitest run tests/mutation-gate.test.ts`
- [ ] `consistencyFailures` covers the profile table (test: a missing or unknown profile fails)
- [ ] DoD row 45 says "nothing excluded" with a CCR; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [ ] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Out of scope

- The runner (T-P2-101); raising scores (T-P2-64, T-P2-69).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-100"; record D-15.
