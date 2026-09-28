---
id: T-P2-04
title: "Expression emission"
phase: P2
lane: translate
status: claimed
owner: omp-lean-p1-04
claimed_at: 2026-09-28T15:50:05Z
size: L
priority: critical-path
depends_on: [T-P2-03, T-P1-07]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/expr.test.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-007, ADR-EL-008]
evidence: []
---

# T-P2-04 — Expression emission

> **Status:** `todo` · **Size:** L · **Lane:** translate · **Priority:** critical-path
> **Depends on:** [T-P2-03](T-P2-03-emit-types.md), [T-P1-07](../../P1-lean-core/tasks/T-P1-07-array-builtins.md)
> **Unblocks:** [T-P2-05](T-P2-05-emit-statements-loops.md)

## Goal

Every TsirExpr lowers to Lean in `JsResult` via `do`. Fallible operations (checked `JsNum` ops, `index`, library calls that can throw, user calls) are bound with `←`; pure sub-expressions stay pure; `logic` keeps short-circuiting; `cond` → `if`; object literals → structure constructors; `spreadUpdate` → `{ base with … }`; lambdas → `fun`, pure or monadic per their effect summary; `assumeCast` → the value plus an assumption comment id.

## Why

The expression layer is where the JS semantics tables (P1) meet generated code. Getting pure-vs-monadic right keeps proofs small (R-6) without losing soundness.

## Read first

- [TSIR outline › Expressions](../../../reference/TSIR-v0-outline.md)
- `spec/components/006-jsnum-semantics.md`, `012-jsstring-builtins.md`

## Deliverables

- `expr.ts` with an A-normal-form pass (introduce `let x ← …` for fallible sub-terms in left-to-right JS evaluation order)
- tests: evaluation order (`f() + g()` binds f then g), short-circuit (`a && f()` doesn't call f when a is false), string concat with numbers, optional chaining chains, a spread update

## Instructions

1. JS evaluates operands left to right. The ANF pass must preserve that order exactly, even when the Lean term could reorder pure parts (a comment in the code must say why).
2. The `num` op names map 1:1 to `TsLean.Num` functions. Keep a table and a test that every op in the TSIR schema has an entry.

## Acceptance criteria

- [ ] `pnpm vitest run packages/translate/test/expr.test.ts` passes
- [ ] a coverage test: every TsirExpr `k` has at least one emission test
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `a ?? b` must evaluate `b` only when `a` is `null`/`undefined`.
- Don't emit `native` Lean arithmetic on `Int` for JS numbers. Always go through `JsNum`.

## Out of scope

- Statements

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
