---
id: T-M0-06
title: "Declare the Nat number model as an explicit assumption"
phase: M0
lane: legacy
status: claimed
owner: omp-proc-m0-06
claimed_at: 2026-09-27T05:16:28Z
size: S
priority: normal
depends_on: [T-M0-01]
human_gate: null
touches:
  - "src/report.ts"
  - "fixtures/assumptions/*.json"
  - "docs/unsupported-features.md"
  - "docs/troubleshooting.md"
  - "proof/Proof/NumberGuardErasure.lean"
  - "spec/subset/002-supported-subset-v1.md"
  - "spec/README.md"
kpis: [TSL-S4]
adrs: []
evidence: [EV-04]
ccr: CCR-EL-110
---

# T-M0-06 — Declare the Nat number model as an explicit assumption

> **Status:** `todo` · **Size:** S · **Lane:** legacy · **Priority:** normal
> **Depends on:** [T-M0-01](T-M0-01-baseline-and-freeze.md)
> **Unblocks:** [T-M0-07](T-M0-07-fix-utf16-sort.md), [T-M0-EXIT](T-M0-EXIT-m0-exit.md)

## Goal

The legacy verification reports (the report legs in `src/report.ts`) and the user docs say, in plain words, that TS `number` is modelled as Lean `Nat` (non-negative integers; subtraction saturates at 0; fractions, NaN and Infinity are outside the model), and that the `NumberGuardErasure` theorems are only about that restricted model.

## Why

EV-04: on the same ledger input, TS yields −2 and the model yields 0. Until the new pipeline replaces the model (P1/P2), the honest fix is to **declare** it (PRD §28 trust boundary; harness honesty rules). `NumberGuardErasure` proves that a guard reduces to positivity, which is vacuous under Nat (08 P-4).

## Read first

- [EV-04](../../../../.research/evidence/EVIDENCE-LOG.md)
- [08-review P-1, P-4](../../../../.research/08-review.md)
- `fixtures/assumptions/*.json` (assumptions/0 format)
- `src/report.ts` (how assumptions reach the report)

## Deliverables

- an assumption entry (id `ASM-NUM-NAT`) emitted for every report leg in `src/report.ts` whose fixture uses `number` (only those legs produce reports; review I16), via the existing assumptions/0 side-files
- docs updates (unsupported-features: the number row; troubleshooting: 'why does my subtraction theorem hold?')
- a doc-comment paragraph in `proof/Proof/NumberGuardErasure.lean`
- a note on the `number → Nat` subset rule (SUB-R-018) in `spec/subset/002-supported-subset-v1.md` citing a new CCR row (the citation site `check-ccr` requires)

## Instructions

1. List the report legs in `src/report.ts` and which fixtures they cover. Add `ASM-NUM-NAT` to those fixtures' assumption side-files.
2. Run `node --experimental-strip-types spec/scripts/verification-report.ts --validate` to confirm the reports include it.
3. Update the docs, the proof doc comment and the subset rule note, and add the CCR row.

## Acceptance criteria

- [ ] `node --experimental-strip-types spec/scripts/verification-report.ts --validate` exits 0 and its output lists ASM-NUM-NAT for each number-using leg
- [ ] `grep -n "Nat" docs/unsupported-features.md` shows the new row
- [ ] `node spec/scripts/check-ccr.mjs` exits 0
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't change the extractor's number mapping here. The real fix is the JsNum model (T-P1-03/04 + P2).

## Out of scope

- Changing `number → Nat` in `src/extract.ts`

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
