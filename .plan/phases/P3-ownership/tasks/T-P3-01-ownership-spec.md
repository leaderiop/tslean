---
id: T-P3-01
title: "Ownership & identity semantics spec"
phase: P3
lane: front
status: claimed
owner: omp-lean-p1-06
claimed_at: 2026-09-28T06:05Z
ccr: CCR-EL-132
size: M
priority: normal
depends_on: [T-P0-10, T-M0-10c, T-P0-EXIT]
human_gate: null
touches:
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/index.yaml"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
kpis: []
adrs: [ADR-EL-012]
evidence: []
---

# T-P3-01 — Ownership & identity semantics spec

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-10](../../P0-front-end/tasks/T-P0-10-effects-trust.md), [T-M0-10c](../../M0-stabilize/tasks/T-M0-10c-adrs-batch-c.md), [T-P0-EXIT](../../P0-front-end/tasks/T-P0-EXIT-p0-exit.md)
> **Unblocks:** [T-P3-02](T-P3-02-local-mutation.md), [T-P3-03](T-P3-03-identity-rule.md), [T-P3-04](T-P3-04-exactness.md)

## Goal

`spec/components/007-ownership-tier1.md` defines places, allocation sites, escape, uniqueness at call sites, the identity rule, exactness, the live-iteration rule, the throw-path rule, callbacks/captures, the realm assumptions (verbatim report text), and the `TSL-E300–E399` codes.

## Why

The analysis is the soundness boundary of the whole functional translation. It needs a written, reviewable rule set before code (harness: spec first).

## Read first

- [07 §3 Tier 1](../../../../.research/07-aeneas-for-typescript.md)
- [08 D-4, D-5, D-6](../../../../.research/08-review.md)
- the Aeneas borrow-checking paper (ICFP 2024, doi 10.1145/3674640), for the style of rules

## Deliverables

- the spec doc + codes + a CCR row

## Instructions

1. Write each rule as a precondition on TSIR plus the refusal code and a two-line JS counterexample showing what would go wrong without it.

## Acceptance criteria

- [ ] spec gates exit 0
- [ ] every rule has a JS counterexample, and the counterexamples are later turned into negative fixtures (T-P3-07)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Keep Tier 1 conservative. Anything not clearly safe is refused, and P8 is where precision grows.

## Out of scope

- Implementation

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
