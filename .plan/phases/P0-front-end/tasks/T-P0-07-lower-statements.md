---
id: T-P0-07
title: "Lowering: statements and control flow"
phase: P0
lane: front
status: review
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

> **Status:** `review` · **Size:** L · **Lane:** front · **Priority:** critical-path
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

- [x] `pnpm vitest run packages/front/test/lower-stmt.test.ts` passes
- [x] each E23x/E24x code has a negative test
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `for (const x of arr)` where the body mutates `arr`: JS iteration is live, the Lean `for` is a snapshot. Don't refuse here (P3 has the ownership information); add a TODO diagnostic hook the P3 task fills in (see T-P3-02).

## Out of scope

- Functions and modules (T-P0-08)
- Ownership decisions (P3)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T16:58Z · omp-proc-m0-06 · in-progress → review
- Did: `packages/front/src/lower/stmt.ts` lowers statements to TSIR with structure preserved: `let`/`const` (NodeFlags 1/2 discriminates mutability; multiple declarators lower to one `let` each; destructuring refuses E230), plain and compound assignment (`x = v`, `x += v`, `x -= v`, `obj.f = v`, `arr[i] = v`) lowered as `assign` over a `Place` (local/field/index, rooted at an in-scope local so P3 can decide ownership; compound desugars through `desugarCompoundAssignment` with a per-level typed read-back; string `+=` concatenates via `strConcat`), `if`/`else`/`else if` chains (non-block arms supported), `switch` with empty-case grouping into multi-match `CaseMatch.values` and fall-through refused, `for…of` (single `const` binding), `for(;;)`/`while`/`do…while` as `loop` with init/cond/update in their natural shapes, labeled loops (`loop.label`/`forOf.label` via a per-context pending-label stack in a WeakMap keyed by `LowerContext`), bare and labeled `break` (any enclosing labeled loop), `continue` (innermost labeled loop only — multi-level refuses), `return`, `throw`, `try`/`catch`(with/without binding)/`finally`, expression and empty statements, block scoping (scope map saved/restored per block and per loop head). Refusals registered: TSL-E230 (unsupported statement form — also covers destructuring declarations, non-literal switch cases, bare break/continue outside loops), TSL-E231 `var`, TSL-E232 function declaration in a block, TSL-E233 for…in, TSL-E234 `with`, TSL-E235 non-empty case fall-through, TSL-E236 label on a non-loop statement, TSL-E237 continue to an outer labeled loop, TSL-E238 yield outside a registered generator block (statement AND expression-statement positions — tsgo parses `yield e` as ExpressionStatement{YieldExpression}). Codes added to `packages/front/src/diagnostics.ts` CODES (the block-28 texts' registered home, T-P0-02/P0-06 pattern) and the EL-COMP-008 registry (revision 1.4 block, CCR-EL-120). The for…of live-iteration pitfall carries a TODO(T-P3-02) diagnostic hook at the lowering site; loop translation is faithfully deferred to the translator per ADR-EL-010.
- Acceptance: `pnpm vitest run packages/front/test/lower-stmt.test.ts` → exit 0, 24/24 tests (positives: mutability flags, place shapes, if chains, tag switch + grouped multi-match `["A","B"]`, forOf binding/label, while/doWhile/for shapes, for-without-condition cond null, nested break, labeled break `outer`, try shapes, expression/empty statements; negatives: one per TSL-E230–E238); front hygiene `ok` exit 0; `pnpm exec tsc -p packages/tsconfig.json --noEmit` exit 0; `pnpm check` → exit 0 on the branch (ratchet within baseline, determinism 47/47, dashboard 32/32 + 36/36 0 misfires, Vitest green incl. the new battery, TsLean axiom audits clean, package typecheck); `node scripts/check-plan.mjs` → exit 0 (150 tasks); spec gates: check-subset-rules 0, check-registries 0, check-links 0, check-ccr 0 (120 registered / 120 cited); `git diff --stat main...HEAD` → 7 files: all five touch-paths + `packages/front/src/diagnostics.ts` (the code texts' registered home, T-P0-02/P0-06 §6.3 pattern) + this task file; gate drift (dashboard/census generatedAt) restored.
- Evidence: branch `tsl/T-P0-07-lower-statements` at the review flip; worktree `../tsl-T-P0-07-stmts`; CCR-EL-120 at spec/README revision 1.125, cited in EL-COMP-008 revision 1.4; battery `packages/front/test/lower-stmt.test.ts`, fixtures `packages/front/test/fixtures/stmt/`.
- Deviations: (1) `packages/front/src/diagnostics.ts` added to the effective touches (§6.3, T-P0-02/P0-06 pattern: the E-code texts' home is not the registry file). (2) TSL-E230 doubles as the unsupported-statement catch-all (mirroring E214's role for expressions) and additionally covers destructuring declarations and bare break/continue outside loops. (3) Block-bodied lambdas still refuse E214 at the expression level — their bodies now have a consumer (`lowerFunctionBody`), and the one-line lift lands with T-P0-08's function lowering.
- Open: none.
- Next: T-P0-08 consumes `lowerFunctionBody` (function bodies, `declNames` for module-level ids, EffectSummary derivation from the emitted `assign` Places) and can lift the lambda E214 refusal now that statement bodies lower.
