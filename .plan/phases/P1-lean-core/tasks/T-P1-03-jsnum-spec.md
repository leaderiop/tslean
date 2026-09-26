---
id: T-P1-03
title: "JsNum normative semantics spec"
phase: P1
lane: lean
status: in-progress
owner: codex-p1-03
claimed_at: 2026-09-26T22:39:51Z
size: M
priority: normal
depends_on: [T-M0-10b]
human_gate: null
touches:
  - "spec/components/006-jsnum-semantics.md"
  - "spec/components/index.yaml"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-008]
evidence: [EV-04, EV-17]
ccr: CCR-EL-101
---

# T-P1-03 — JsNum normative semantics spec

> **Status:** `in-progress` · **Size:** M · **Lane:** lean · **Priority:** normal
> **Depends on:** [T-M0-10b](../../M0-stabilize/tasks/T-M0-10b-adrs-batch-b.md)
> **Unblocks:** [T-P1-04](T-P1-04-jsnum-impl-grid.md), [T-PS-01](../../PS-smt/tasks/T-PS-01-smt-encoder.md)

## Goal

`spec/components/006-jsnum-semantics.md` is the normative, reviewed operator-by-operator semantics of `JsNum`, derived from the planning reference and ECMA-262 §6.1.6.1, with the −0 folding argument and the input-domain rule.

## Why

Number semantics are where the legacy model is unsound (EV-04) and where the reviewer found the most gaps (review T1/T2). A normative table lets the Lean implementation, the grid tests, the translator and DRT all target the same thing.

## Read first

- [reference/JSNUM-semantics.md](../../../reference/JSNUM-semantics.md)
- ECMA-262 §6.1.6.1 (Number type) and §13 (operators)
- [08-review D-3, T1, T2](../../../../.research/08-review.md)

## Deliverables

- the spec doc (Document Control header, tables, justification section, an explicit refused-operations list), registered, plus a CCR row

## Instructions

1. Verify every row in Node (`node -p`) while writing it. Where the reference is wrong, correct it and note that in the handoff.
2. Cross-check `%` (`Int.tmod`), floor/trunc division (`Int.fdiv`/`Int.tdiv`) and the `String()` threshold (`10^21`).

## Acceptance criteria

- [ ] spec gates exit 0
- [ ] the doc contains every operator listed in the reference plus the refused list
- [ ] a reviewer ran ≥ 20 spot checks in Node and listed them in the handoff
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `Math.round` rounds .5 toward +∞ (`Math.round(-2.5) = -2`). Irrelevant for ints, but document it for when `frac` gets values later.

## Out of scope

- The implementation (T-P1-04)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
