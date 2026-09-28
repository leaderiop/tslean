---
id: T-P1-20
title: "Recursive self-ref discriminator under full guarding (timeboxed hardening)"
phase: P1
lane: lean
status: claimed
owner: omp-proc-m0-06
claimed_at: 2026-09-28T13:25:00Z
size: L
priority: normal
depends_on: [T-P1-19]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/types.ts"
  - "packages/front/test/hardening.test.ts"
  - "packages/front/test/union-capability.test.ts"
  - "fixtures/golden/tsir/manifest.json"
  - "spec/components/009-discriminated-unions.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: [ADR-EL-003]
evidence: []
ccr: CCR-EL-139
---

# T-P1-20 — Recursive self-ref discriminator under full guarding (timeboxed hardening)

> **Status:** `claimed` · **Size:** L · **Lane:** lean · **Priority:** high
> **Depends on:** [T-P1-19](T-P1-19-typeat-contract-and-ordering.md)
> **Unblocks:** TSL-C1 re-measurement

## Goal

Land the atomic typeAt-contract + ordering + registered-union landing WITH all 24 typeAt sites guarded, by fixing the one uncovered discriminator failure: under full guarding, the recursive-union instance (`pickStep__ref(…#Plan)`) no longer forms — a guarded typeAt on the recursive self-ref path returns a diagnostic. Find that call, fix it (or guard it with the sharp refusal), and re-measure.

TIMEBOX (coordinator constraint): if the fix cascades into the tsgo server-isolation question (the collection→lowering checker-state degradation is SERVER-hosted), STOP at the discriminator diagnosis, record the runner question as a P2-16-adjacent infrastructure finding, and close honestly.

## Why

T-P1-19's four-state matrix: the landing works under the partial contract but regresses the recursive instance under the full contract; the board needs a landed E103 movement or an honest structural declaration that E103's floor is the unknown model (P2).

## Read first

- T-P1-19's handoff (findings 3 + 4)

## Deliverables

- the failing call identified + fixed (or the honest stop recorded)
- `pickStep__ref(…#Plan)` forming under FULL guarding (hardening test)
- census re-run: E103 before/after (deterministic); goldens regenerated if the set shifts

## Instructions

1. Instrument the planner's mapArg on the hardening fixture under full guarding; find the failing typeAt/mapType call.
2. Fix the call (remote-handle unwrap like qualifiedTextOf's view pattern, or a guard) — never widen the unification walk.

## Acceptance criteria

- [ ] `pickStep__ref(…#Plan)` forms under full guarding (hardening test green)
- [ ] census re-run: E103 before/after in the handoff; deterministic
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Never widen the unification walk (the exponential-class bug).
- The checker-state degradation is SERVER-hosted — client session splits do not isolate it.

## Out of scope

- The unknown/JSON model (P2); the runner server-isolation change (recorded, not built)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
