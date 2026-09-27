---
id: T-P0-07
title: "Lowering: statements and control flow"
phase: P0
lane: front
status: claimed
owner: omp-proc-m0-06
claimed_at: 2026-09-27T16:07:24Z
size: L
priority: critical-path
depends_on: [T-P0-06]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/lower-stmt.test.ts"
  - "packages/front/test/fixtures/stmt/**"
  - "spec/components/008-tsl-diagnostics.md"
kpis: [TSL-C1, TSL-M2]
adrs: [ADR-EL-010, ADR-EL-001]
evidence: [EV-02, EV-03]
ccr: CCR-EL-120
---

# T-P0-07 — Lowering: statements and control flow

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** critical-path
> **Depends on:** [T-P0-06](T-P0-06-lower-expressions.md)
> **Unblocks:** [T-P0-08](T-P0-08-lower-functions-modules.md), [T-P3-02](../../P3-ownership/tasks/T-P3-02-local-mutation.md), [T-P0-18](T-P0-18-thrown-types.md)

## Goal

Statements lower to TSIR with structure preserved: `const`/`let` (mutable flag), assignment to locals (and to fields of locals, recorded for P3), `if`/`else`, `switch` (no fall-through except empty-case grouping), `for…of`, `for(;;)`/`while`/`do…while` as `loop`, `break`/`continue` (labels recorded), `return`, `throw`, `try`/`catch`/`finally`, and expression statements.

## Why

The legacy extractor refuses `let` and loops (E030/E033) and instead resynthesizes a few specific loops into recursion (≈ 950 LOC of idiom code, EV-02). Keeping control flow in the IR and letting the translator decide the Lean shape (ADR-EL-010) is what makes growth construct-based instead of idiom-based (ADR-EL-001).

## Read first

- [TSIR outline › Statements](../../../reference/TSIR-v0-outline.md)
- [ADR-EL-010 draft](../../../decisions/README.md)
- `spec/subset/002-supported-subset-v1.md` rows citing E030/E033 (what the corpus contains)

## Deliverables

- `stmt.ts` with the lowering above; `switch` case grouping; loop labels
- refusal codes E231–E250 (fall-through with a non-empty body, `for…in`, `with`, labeled statements that aren't loops, `continue` to an outer label, generator `yield` outside a registered genBlock, `var` declarations (hoisting), function declarations inside blocks)
- tests: each statement form; nested loops with `break`; `try` with `finally`; `switch` over a discriminated union's tag

## Instructions

1. Scope handling: `let`/`const` are block-scoped, so push and pop scopes per block. `var` is refused (hoisting semantics).
2. Record assignments to non-locals (`obj.f = v`, `arr[i] = v`, `arr.push(v)`) as `assign` with a `Place` and flag the function's effect summary. Legality is checked in P3.
3. Don't decide the loop translation here. Emit `forOf` or `loop` faithfully.

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/lower-stmt.test.ts` passes
- [ ] each E23x/E24x code has a negative test
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `for (const x of arr)` where the body mutates `arr`: JS iteration is live, the Lean `for` is a snapshot. Don't refuse here (P3 has the ownership information); add a TODO diagnostic hook the P3 task fills in (see T-P3-02).

## Out of scope

- Functions and modules (T-P0-08)
- Ownership decisions (P3)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
