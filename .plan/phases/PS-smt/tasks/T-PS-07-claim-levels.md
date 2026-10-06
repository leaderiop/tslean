---
id: T-PS-07
title: "Claim levels in reports + the report-claims gate"
phase: PS
lane: evidence
status: claimed
owner: impl-T-CLAIM-05
claimed_at: 2026-10-06T04:19Z
size: M
priority: critical-path
depends_on: [T-PS-04, T-PS-10, T-PS-12, T-PS-20, T-P2-10, T-P4-05]
human_gate: null
touches:
  - "packages/cli/src/commands/verify.ts"
  - "spec/components/013-tsl-report.md"
  - "scripts/check-report-claims.mjs"
  - "scripts/check-steps/90-report-claims.mjs"
  - "spec/README.md"
kpis: [TSL-S8, TSL-S4]
adrs: [ADR-EL-015]
evidence: []
---

# T-PS-07 — Claim levels in reports + the report-claims gate

> **Status:** `todo` · **Size:** M · **Lane:** evidence · **Priority:** critical-path
> **Depends on:** [T-PS-04](T-PS-04-smt-replay.md), [T-PS-10](T-PS-10-early-return-encoding.md), [T-PS-12](T-PS-12-wire-spec-annotations.md), [T-PS-20](T-PS-20-report-counterexample-inputs.md), [T-P2-10](../../P2-translator/tasks/T-P2-10-cli-verify-report.md), [T-P4-05](../../P4-drt/tasks/T-P4-05-drt-gate.md)
> **Unblocks:** [T-PS-09](T-PS-09-ps09-normative.md), [T-P6-03a](../../P6-generality/tasks/T-P6-03a-generality-proofs-a.md), [T-P6-03b](../../P6-generality/tasks/T-P6-03b-generality-proofs-b.md), [T-P6-03c](../../P6-generality/tasks/T-P6-03c-generality-proofs-c.md)

## Goal

`report.json` carries per property: PROVEN (Lean), BOUNDED(N) (SMT), TESTED(K, seed) (DRT), REFUTED (confirmed counterexample), ASSUMED (trust points). `check-report-claims.mjs` fails if any PROVEN depends on a non-standard axiom, or any REFUTED lacks a replay record.

## Why

PRD §57: 'Lean kernel checks theorem' is fundamentally different from 'tool says verified'. The report must keep the levels separate (ARCHITECTURE §6, ADR-EL-015).

## Read first

- `spec/components/013-tsl-report.md` (T-P2-10)
- [ARCHITECTURE §6](../../../ARCHITECTURE.md)

## Deliverables

- the report changes + spec update + the gate script + a CCR row

## Instructions

1. A property's headline level is the strongest **sound** one available. Weaker levels are listed as supporting evidence.

## Acceptance criteria

- [ ] `node scripts/check-report-claims.mjs` exits 0 on the corpus report
- [ ] a tampered report (PROVEN with `sorryAx`) makes it exit 1
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
