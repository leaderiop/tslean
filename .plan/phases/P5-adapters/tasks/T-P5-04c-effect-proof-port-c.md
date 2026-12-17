---
id: T-P5-04c
title: "Effect proof port: LedgerAccounting, TransferSafety"
phase: P5
lane: adapters
status: in-progress
owner: wf102-impl-T-P5-04c
claimed_at: "2026-12-17T07:12:55Z"
size: M
priority: normal
depends_on: [T-P5-03b]
human_gate: null
touches:
  - "proof/TsLeanProofs/LedgerAccounting.lean"
  - "proof/TsLeanProofs/TransferSafety.lean"
  - "proof/TsLeanProofs.lean"
  - ".plan/reports/P5-proof-port/T-P5-04c.md"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: [TSL-E3]
adrs: [ADR-EL-016]
evidence: []
---

# T-P5-04c — Effect proof port: LedgerAccounting, TransferSafety

> **Status:** `todo` · **Size:** M · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-03b](T-P5-03b-effect-translate.md)
> **Unblocks:** [T-P5-EXIT](T-P5-EXIT-p5-exit.md)

## Goal

Port LedgerAccounting, TransferSafety (≈ 18 theorems) to the new model, or document each as obsolete with evidence, in `.plan/reports/P5-proof-port/T-P5-04c.md`.

## Why

The PRD's headline use cases must be PROVEN in the new pipeline before cutover (ARCHITECTURE cutover checklist).

## Read first

- the legacy proofs
- the translated corpus modules
- EV-04, EV-13

## Deliverables

- ported proofs + the report file

## Instructions

1. Add imports to `proof/TsLeanProofs.lean` (append-only).
2. Ledger: restate conservation with the **unique-account-names** precondition Z3 found (EV-13/14) and safe-int balances. Record the old theorem's hidden Nat dependence.
3. Use only the facade.

## Acceptance criteria

- [ ] `lake build TsLeanProofs` exits 0
- [ ] the axiom check passes
- [ ] every listed theorem appears in the report
- [ ] the verify digest is regenerated with `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` (gate: `packages/cli/test/verify.test.ts`); the claims part changes only by the added theorems (R2/R3)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't reintroduce Nat. Preconditions carry the domain.
- 'Obsolete' needs a concrete reason.

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
