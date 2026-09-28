---
id: T-P2-05
title: "Statement and loop emission"
phase: P2
lane: translate
status: claimed
owner: omp-lean-p1-04
claimed_at: 2026-09-28T16:10:46Z
size: L
priority: critical-path
depends_on: [T-P2-04]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/loops.ts"
  - "packages/translate/test/stmt.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
kpis: [TSL-M2]
adrs: [ADR-EL-010]
evidence: [EV-22]
---

# T-P2-05 — Statement and loop emission

> **Status:** `todo` · **Size:** L · **Lane:** translate · **Priority:** critical-path
> **Depends on:** [T-P2-04](T-P2-04-emit-expressions.md)
> **Unblocks:** [T-P2-06](T-P2-06-emit-functions.md)

## Goal

Statements lower to `do` blocks: `let`/`let mut`, assignment, `if`, `switch` → `match` (tag) or `if` chains (literals), early `return`, `throw` → `throwJs`, `try/catch/finally` → `tryCatch` + finally sequencing, `forOf` → Lean `for x in xs do` (with `break`/`continue`), and `loop` (while/for/do-while) → a local `partial_fixpoint` helper whose parameters are the loop-carried mutable locals. Early exit across nested loops is refused (ADR-EL-010).

## Why

This replaces the legacy idiom resynthesizers (≈ 950 LOC, EV-02) with one uniform translation. EV-22 proved the `for` + checked-arithmetic shape is verifiable with the facade.

## Read first

- [ADR-EL-010](../../../decisions/README.md)
- [Lean carrier notes](../../../reference/LEAN-carrier-notes.md)
- [EV-22](../../../../.research/evidence/EVIDENCE-LOG.md)

## Deliverables

- `stmt.ts`, `loops.ts`
- tests: nested `for` with `break`; a `while` → helper def + call; `return` inside `for` (allowed at depth 1, it's Lean's `for` early return); `return` from a nested loop → refused; `finally` running on throw and on return

## Instructions

1. Loop helpers: `def <fn>.loop_<n> (carried…) : JsResult ε (carried…) := do … partial_fixpoint`, placed before the function. The loop state is a tuple or structure of the mutable locals the body assigns.
2. `continue`/`break` in `loop`-helpers: `continue` = recurse with updated state; `break` = return the state.

## Acceptance criteria

- [ ] `pnpm vitest run packages/translate/test/stmt.test.ts` passes
- [ ] each emitted test module compiles against TsLean
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `finally` semantics: it runs on normal completion, on `throw` and on `return`, and a `return` inside `finally` overrides. v0: refuse `return`/`throw` inside `finally` (TSL-E5xx).

## Out of scope

- Function-level recursion (T-P2-06)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
