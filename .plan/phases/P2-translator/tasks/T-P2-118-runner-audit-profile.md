---
id: T-P2-118
title: "Runner attests an ignoreStatic package (translate) through the audit profile's Phases A, B and C"
phase: P2
lane: process
status: in-progress
owner: wf49-impl-T-P2-118
claimed_at: "2026-12-12T07:02:58Z"
size: S
priority: normal
depends_on: [T-P2-100]
human_gate: null
touches:
  - "scripts/mutation-runner.mjs"
  - "tests/mutation-runner.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P2-118 — Runner attests translate through the audit profile

> **Status:** `todo` · **Size:** S · **Lane:** process · **Priority:** normal
> **Decision:** [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clauses 2 and 8. Filed by wf48-impl-T-P2-100 (§6 step 5): T-P2-100 delivers `auditRuns` in `scripts/mutation-ledger.mjs`, but the runner (T-P2-101, `scripts/mutation-runner.mjs`, outside T-P2-100's touches) still skips every package whose Stryker config sets `ignoreStatic`. **§7 exception (a):** the diff touches `scripts/**`.

## Goal

`node scripts/mutation-runner.mjs` attests `@ts-lean/translate` under the audit profile: Phase A, then Phases B and C through `auditRuns` (T-P2-100), then the timeout re-confirmation, verify and publish. No package is skipped for `ignoreStatic` any more.

## Why

T-P2-69's sequence needs "the T-P2-101 runner attest translate at a pinned `main` commit C0 under the audit profile (Phases A, B, C)". The runner's `attestPackage` returns `skipped` with "its Stryker config sets ignoreStatic (the iterate profile), which no attestation accepts until the audit profile (T-P2-100) exists" (`scripts/mutation-runner.mjs`, `DEFAULT_STAGES.ignoresStatic`).

## Read first

- `scripts/mutation-ledger.mjs`: `auditRuns`, `auditTargets`, `resultPhases`, the `profile` clause of `verify` (T-P2-100).
- `stryker.config.gate.mjs` `PROFILES`, `ignoreStaticOf`; `stryker.config.mjs` (`TSL_STRYKER_PROFILE`, `TSL_STRYKER_PHASE`).
- `scripts/mutation-runner.mjs` `attestPackage`, `DEFAULT_STAGES`; `.reports/tsl/mutation-pilot/README.md` (T-P2-99: Phase B and C costs, translate cycle 5.4 to 11.9 wall-days at one slot).

## Deliverables

- `scripts/mutation-runner.mjs`: the cold stage becomes the audit stage (`auditRuns` with the package and concurrency env); the evidence carries its runs (each with its phase); the `ignoresStatic` skip is removed; the header and the slot/load waits cover each phase run (every Phase B and C run is a Stryker run under §14's cap of 3).
- `tests/mutation-runner.test.ts`: an `ignoreStatic` fixture package is attested with Phases A to C (fake stages), and its manifest records the phases.

## Instructions

1. Test first: replace the "skips an ignoreStatic (iterate-profile) package" test with one that attests it through fake `auditRuns` stages.
2. Wait for the load and the Stryker slot before each phase run, not only before Phase A.

## Acceptance criteria

- [ ] `npx vitest run tests/mutation-runner.test.ts tests/mutation-gate.test.ts tests/mutation-ledger.test.ts` → exit 0, including the ignoreStatic package attested with Phases A, B and C
- [ ] `rg -n "until the audit profile" scripts/mutation-runner.mjs` → no match
- [ ] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Out of scope

- Running the translate attestation itself (T-P2-69, by the orchestrator); the profile table and the verifier (T-P2-100).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12 · wf48-impl-T-P2-100 · created
- Filed from T-P2-100 (§6 step 5): the audit profile exists in `scripts/mutation-ledger.mjs` (`auditRuns`), and the runner, outside T-P2-100's touches, still skips translate. T-P2-69 gains `depends_on` T-P2-118.
