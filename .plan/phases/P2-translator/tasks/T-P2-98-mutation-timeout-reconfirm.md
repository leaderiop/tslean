---
id: T-P2-98
title: "Timeout re-confirmation inside the attestation: time-based Timeouts re-run through the seeded primitive at load ≤ 24, timeoutFactor ×2"
phase: P2
lane: process
status: in-progress
owner: wf45-impl-T-P2-98
claimed_at: "2026-12-11T11:14:01Z"
size: M
priority: normal
depends_on: [T-P2-96]
human_gate: null
touches:
  - "scripts/mutation-ledger.mjs"
  - "tests/mutation-timeouts.test.ts"
  - "tests/fixtures/mutation-timeouts/**"
  - "stryker.config.gate.mjs"
  - "tests/mutation-ledger.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-98 — Timeout re-confirmation

> **Status:** `todo` · **Size:** M · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clause 9. **§7 exception (a):** the diff touches `scripts/**`, so this is a solo merge with the implementer's one full check.

## Goal

Before an attestation is published, every time-based Timeout is re-run through the seeded primitive at 1-minute load ≤ 24 with `timeoutFactor` ×2; only Hit-limit timeouts and timeouts that repeat count as detected, and a mutant killed only by a flaky-list test is re-verified the same way.

## Why

On a machine at load 20 to 70, a slow test looks like a non-terminating mutant. T-P2-74's area2 report holds one time-based timeout (`stmt.ts:596`) beside 7 Hit-limit ones. D-15 counts an unconfirmed time-based timeout as undetected.

## Read first

- D-15 Decision 4 and 9; `scripts/mutation-ledger.mjs` (T-P2-96: the seeded primitive, the manifest's timeout split); the flaky-test list used by §11.10 reviews.

## Deliverables

- `scripts/mutation-ledger.mjs`: a `reconfirmTimeouts` stage run inside the attestation before `publish`, recording in the manifest each re-run (mutant key, load samples, factor, outcome).
- Tests in `tests/mutation-timeouts.test.ts`.

## Instructions

1. Wait (re-checking `/proc/loadavg`) until the 1-minute load is ≤ 24 before the re-run; record the samples.
2. R = every time-based Timeout plus every mutant whose only killers are on the flaky list; run R through the seeded primitive at full scope with `timeoutFactor` ×2.
3. A repeat timeout (or a kill by a non-flaky test) is detected; anything else is undetected, and the manifest says why.

## Acceptance criteria

- [ ] tests show the attestation is refused (not published) while any time-based timeout is unconfirmed
- [ ] a repeated timeout counts as detected and a non-repeating one as undetected — test
- [ ] a flaky-only kill is re-verified — test
- [ ] `npx vitest run tests/mutation-timeouts.test.ts` green
- [ ] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Out of scope

- The runner (T-P2-101); scoring (T-P2-95).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-98"; record D-15.

### 2026-12-11T11:30Z · wf45-impl-T-P2-98 · claimed → in-progress
- §6.3 scope amendment: `stryker.config.gate.mjs` (fullDenominatorScore gains an `unconfirmedKills` option, so a mutant still killed only by a known-flaky test after the re-run scores undetected without rewriting the stored merged report) and `tests/mutation-ledger.test.ts` (its `VERIFY_CLAUSES` pin gains the new `timeouts` clause). No claimed, in-progress or review task lists either path (checked 2026-12-11: T-P2-97, T-P2-100, T-P2-108, T-P2-114, T-P2-66 are todo). `vitest.config.ts` changes only by a `SPAWNING_TESTS` entry (PROTOCOL §8: no touch).
