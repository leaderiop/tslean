---
id: T-P4-07
title: "DRT harness mutation check (seeded translator bugs)"
phase: P4
lane: drt
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P4-05]
human_gate: null
touches:
  - "scripts/drt-mutation.mjs"
  - ".reports/tsl/drt/mutation.json"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: [EV-04, EV-11]
---

# T-P4-07 — DRT harness mutation check (seeded translator bugs)

> **Status:** `todo` · **Size:** M · **Lane:** drt · **Priority:** normal
> **Depends on:** [T-P4-05](T-P4-05-drt-gate.md)
> **Unblocks:** [T-P4-EXIT](T-P4-EXIT-p4-exit.md), [T-PS-EXIT](../../PS-smt/tasks/T-PS-EXIT-ps-exit.md), [T-P4-09](T-P4-09-p409-normative.md)

## Goal

`node scripts/drt-mutation.mjs` injects known translator/model bugs one at a time (Nat-style saturating subtraction; code-point string order; `Int.emod` instead of `Int.tmod`; off-by-one `slice`; `includes` with strict NaN; dropping `?? ` short-circuit; reordering left-to-right evaluation) into a temp copy and asserts DRT reports a divergence for each.

## Why

A validation harness is only evidence if it's shown to catch the bugs it's meant to catch (the harness mutation score is a hard P4 row; R-10).

## Read first

- [EV-04, EV-11](../../../../.research/evidence/EVIDENCE-LOG.md) (real bugs of these classes)

## Deliverables

- the script + a JSON report (bug → detected? after how many cases)

## Instructions

1. Mutations are applied to a temp copy of `lean/TsLean` or the translator output, never to the repo.

## Acceptance criteria

- [ ] `node scripts/drt-mutation.mjs` reports 100 % detected
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- If a mutation isn't detected, improve the generators (T-P4-03). Don't drop the mutation.

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
