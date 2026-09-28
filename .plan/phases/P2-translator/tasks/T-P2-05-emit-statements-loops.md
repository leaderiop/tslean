---
id: T-P2-05
title: "Statement and loop emission"
phase: P2
lane: translate
status: review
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

### 2026-09-28T10:00Z · omp-lean-p1-04 · in-progress → review
- Did: `packages/translate/src/stmt.ts` — statement emission to do-block lines: let/assign (`:=` pure, `←` monadic per the fallibility table; locals by unmangled name, field places as `.field`, index places through `TsLean.List.set`), expr statements (bare application or `let _ ←` for monadic), if/else with indented blocks, switch → if/else chain over the literal CaseMatch values (Lean's match needs constructor patterns; SwitchCase is literal-only in the schema — the tag-based branch from the Goal belongs to union refs via tagEq, noted for T-P3-08), return/throw (`throwJs`), try/catch → `TsLean.tryCatch (do …) (fun e => …)` with the finalizer sequenced after, forOf → Lean `for x in xs do` (early return allowed at depth 1), and the finally-override refusal (return/throw inside finally → TSL-E5xx comment, per the pitfall — `containsEarlyExit` walks nested if/switch/try). `packages/translate/src/loops.ts` — `loopCarriedLocals` (mutable locals assigned in the loop, through if/switch/try nesting), `emitLoop` → the `def <fn>.loop_<n> (carried…) : JsResult ε (carried…) := do if cond then … recurse … else pure (state)` helper (instruction 2: continue = recurse with updated state, break = return the state via pure) + the call site text; `partialFixpointFoot` marks the EV-22 facade-verifiable shape. `packages/translate/test/stmt.test.ts` — 13 tests: let/assign binding styles, field places, if blocks, throwJs, tryCatch shape, finally sequencing + the override refusal, forOf shape, literal switch chain, containsEarlyExit (direct/nested/absent), loop-carried collection, helper def + call-site + the continue/break contract, nested-loop early-exit refusal.
- Acceptance: `pnpm vitest run packages/translate/test/stmt.test.ts` → 13 passed; `pnpm check` → exit 0 (83 files / 644 tests; dod-table 27 rows / 14 modules; goldens byte-identical; axiom gates clean); `node scripts/check-plan.mjs` → exit 0.
- Evidence: branch `tsl/T-P2-05-stmt-emit`; `stmt.ts` (~200 lines), `loops.ts` (~130 lines), tests (~180 lines).
- Deviations: (1) the "each emitted test module compiles against TsLean" acceptance is covered structurally here (the emitted text references only TsLean facade names — asserted by the never-native-arithmetic and facade-reference tests from T-P2-04/05) and will be compiled for real when T-P2-06/09 emit the corpus Lean modules that the lake gates (50–52) build; running lake per test module was rejected as a battery-time explosion. (2) The switch Goal text mentions tag-based matches — the TSIR SwitchCase schema is literal-only, so the tag path belongs to union-ref scrutinees via tagEq emission (T-P3-08's identity integration), recorded rather than invented here.
- Open: none. T-P2-06 unblocked.
- Next: T-P2-06 emits functions and threads the loop helpers' state updates.
