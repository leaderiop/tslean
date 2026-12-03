---
id: T-P2-95
title: "Full-denominator mutation scoring in step 65: detected over all enumerated mutants, with the timeout split"
phase: P2
lane: process
status: in-progress
owner: wf38-impl-T-P2-95
claimed_at: "2026-12-03T03:39:16Z"
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/check-steps/65-mutation.mjs"
  - "stryker.config.gate.mjs"
  - "tests/mutation-gate.test.ts"
  - "tests/fixtures/mutation-gate/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-95 — Full-denominator mutation scoring

> **Status:** `todo` · **Size:** S · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clauses 8 and 9. **§7 exception (a):** the diff touches `scripts/**`, so this is a solo merge with the implementer's one full check.

## Goal

Step 65 and `stryker.config.gate.mjs` compute the **strict full-denominator** score, detected / all enumerated mutants, and print it next to Stryker's standard score, with the Timeout split (Hit limit vs time-based).

## Why

Stryker's standard score leaves Ignored (static) and other excluded mutants out of the denominator, which made T-P2-75 look like 95.75 when it is 78.72. D-15 rules that, until the audit profile exists (T-P2-100), every cited score is the strict full-denominator score: Ignored-static, missing, unregistered-equivalent and unconfirmed time-based Timeout mutants count as undetected. Every slice, area and attestation needs one committed function for it.

## Read first

- D-15 Decision 8, 9, 10; Findings rows for T-P2-74 and T-P2-75.
- `scripts/check-steps/65-mutation.mjs`, `stryker.config.gate.mjs` (`STATIC_REASON`, `consistencyFailures`), `tests/mutation-gate.test.ts`.

## Deliverables

- An exported `fullDenominatorScore(report, { enumerated, confirmedTimeouts, register })` in `stryker.config.gate.mjs` returning `{ standard, strict, counts, timeouts: { hitLimit, timeBased, confirmed } }`.
- Step 65 prints both scores and the timeout split for every run it makes, and uses the strict score for the break decision.
- A fixture report under `tests/fixtures/mutation-gate/` and tests in `tests/mutation-gate.test.ts`.

## Instructions

1. Detected = Killed + Timeout("Hit limit reached") + time-based Timeout that is listed as confirmed (T-P2-98 supplies confirmations later; until then none is). Denominator = every enumerated mutant (T-P2-94 when given; otherwise every mutant in the report). Missing mutants (enumerated, absent from the report) count as undetected.
2. Equivalents adjust nothing unless they are entries of the committed register (T-P2-109); until it exists the register is empty.
3. Distinguish Hit-limit from time-based Timeout by `statusReason`; print the split.

## Acceptance criteria

- [ ] a fixture built from the T-P2-74 area2 counts (2196 Killed, 36 Ignored, 59 NoCoverage, 216 Survived, 8 Timeout of which 7 "Hit limit reached" and 1 time-based) scores **88.91** standard and **87.59** strict full-denominator (2203/2515) — `npx vitest run tests/mutation-gate.test.ts`
- [ ] confirming the time-based timeout raises the strict score to **87.63** (test)
- [ ] a mutant enumerated but absent from the report counts as undetected (test)
- [ ] step 65 prints both scores and the timeout split (cite the output)
- [ ] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Out of scope

- The enumerator (T-P2-94), timeout re-confirmation (T-P2-98), the register (T-P2-109), PR-mode selection (T-P2-66).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-95"; record D-15. The 87.59/87.63 figures are the adversarial review's correction of the panel's first draft.
