---
id: T-P5-16
title: "EL-COMP-011 §10 states the Lean oracle's answer for an Effect function (T-P5-14's encoding)"
phase: P5
lane: adapters
status: claimed
owner: wf110-impl-T-P5-16
claimed_at: 2026-12-18T05:49Z
size: S
priority: normal
depends_on: [T-P5-14, T-P6-72]
human_gate: null
touches:
  - "spec/components/011-effect-adapter.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-014, ADR-EL-016]
evidence: []
ccr: CCR-EL-338
---

# T-P5-16 — EL-COMP-011 §10 states the Lean oracle's answer for an Effect function

> **Status:** `todo` · **Size:** S · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-14](T-P5-14-effect-oracle-answer.md), [T-P6-72](../../P6-generality/tasks/T-P6-72-port-operation-contract.md)

## Goal

EL-COMP-011 §10 no longer says that the DRT oracle refuses every position holding an Effect value: it states, by reference to EL-COMP-009 §7, that the oracle answers an Effect function's result (the services argument, the three-channel answer, the unscripted port call) and refuses an Effect value only where T-P5-14 still refuses it.

## Why

T-P5-14 had to record its two semantic decisions (stub reply sequences vs a pure `R`; the port-call log) in EL-COMP-009 §7 and EL-COMP-011 §10, but `spec/components/011-effect-adapter.md` is in the touches of T-P6-72 (claimed by wf105-impl-T-P6-72, amended in 20870165b) when T-P5-14 was claimed. PROTOCOL §6.3(c): T-P5-14 finishes without it and files this follow-up, which depends on both. The normative text lives in EL-COMP-009 §7 (T-P5-14's CCR); this task brings §10's sentence "An Effect value is no `tsl-value/0` value: the DRT oracle and the record codecs refuse a position that holds one" in line with it.

## Read first

- EL-COMP-009 §7 as T-P5-14 leaves it (the Effect request and answer forms, the two decisions)
- EL-COMP-011 §10 (the sentence above), `packages/translate/src/oracle.ts` (`effectOracleOf`)

## Deliverables

- EL-COMP-011 §10: the refusal sentence narrowed to the positions that still have no codec (an Effect value inside a record field, a parameter, a constant), and a pointer to EL-COMP-009 §7 for the answer form and the two decisions; a CCR (Change History of EL-COMP-011 and `spec/README.md`).

## Instructions

1. Reserve the next CCR-EL in the claim commit. Edit only the text; no code changes.

## Acceptance criteria

- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Do not restate the encoding in two places: EL-COMP-009 §7 is normative for the wire forms; §10 points to it.

## Out of scope

- Any change to the oracle or the DRT gate (T-P5-14, T-P5-11).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-17T14:00Z · wf105-impl-T-P5-14 · (new) → todo
- Did: filed from T-P5-14 (PROTOCOL §6.3(c), §6 step 5): `spec/components/011-effect-adapter.md` is held by the claimed T-P6-72; T-P5-14 records its decisions in EL-COMP-009 §7 and drops 011 from its touches. Added to T-P5-EXIT `depends_on`.
- Acceptance: `node scripts/check-plan.mjs --check-trackers` → exit 0
- Deviations: none
- Open: none
- Next: eligible once T-P5-14 and T-P6-72 are `done`.
