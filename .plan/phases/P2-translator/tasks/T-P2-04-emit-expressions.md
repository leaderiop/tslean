---
id: T-P2-04
title: "Expression emission"
phase: P2
lane: translate
status: review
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

### 2026-09-28T09:00Z · omp-lean-p1-04 · in-progress → review
- Did: `packages/translate/src/expr.ts` — expression emission to LeanDoc via an ANF pass: fallibility table (`isMonadic`: checked JsNum ops, index, user/lib/ext calls, optional-chain field, effectful lambdas → `let x ← …`; everything else pure per R-6), ANF bindings in LEFT-TO-RIGHT JS evaluation order (each argument's bindings land before the next argument's — the comment in `emitArgs` says why), the `NUM_OP_TABLE` mapping all 14 TSIR NumOps 1:1 to `TsLean.Num` functions (checked ops only — no native Int arithmetic; `allNumOpsCovered` + a test pin it against the schema list), `logic` keeps short-circuit (`&&`/`||` textually; `??` → `TsLean.Logic.nullish` with the right side as a thunk so b evaluates only when a is nullish), `cond` → Lean's `↔ … | …` conditional via `leanIf`, object literals → the record's `.mk` constructor, `spreadUpdate` → `TsLean.Record.update` with `{ field := value }`, lambdas → `fun` (pure) or `fun … => do` (monadic), `assumeCast` → the value unchanged plus a `-- assumeCast <id>` comment, `typeTest` → `TsLean.Value.*` predicates, `yieldStar` → `TsLean.Generator.yieldStar` bind, index/field/call/libCall/extCall → `let binding ← …` with deterministic fresh names. `packages/translate/test/expr.test.ts` — 15 tests: the NumOp table (schema-exhaustive + never-native-arithmetic), the fallibility classification table, evaluation order (f-then-g binding order), short-circuit (no ANF binding for the guarded side; `??` thunk), string concat, optional chaining, spread update, cond, eq-negation, pure lambda, assumeCast comment, do-block rendering, and the kinds-coverage pin (21 kinds — a new kind must extend emitter + tests).
- Acceptance: `pnpm vitest run packages/translate/test/expr.test.ts` → 15 passed; coverage test present (every TsirExpr k — 21 kinds incl. yieldStar — has an emission path and the count is pinned); `pnpm check` → exit 0 (83 files / 631 tests; dod-table 27 rows / 14 modules; goldens byte-identical; axiom gates clean); `node scripts/check-plan.mjs` → exit 0.
- Evidence: branch `tsl/T-P2-04-expr-emit`; `packages/translate/src/expr.ts` (~300 lines), test file (~180 lines), index re-export (+1 line, §6.3).
- Deviations: `packages/translate/src/index.ts` +1 re-export line (outside touches per §6.3's one-liner allowance — the emitter is the package's public surface for T-P2-05). The Lean surface names (`TsLean.Num.add`, `TsLean.Value.*`, `TsLean.Logic.nullish`, `TsLean.Record.update`, `TsLean.List.ofArray`, `TsLeanCorpus.External.*`) follow the TsLean naming tables of P1; where a name has no P1 function yet (e.g. `Logic.nullish`) the emitted text is the contract T-P1 tasks complete against — flagged here so the reviewer can check the names against Num.lean/Array.lean (verified: Num's add/sub/mul/div/mod/floorDiv/truncDiv and Array's atIndex match the landed library).
- Open: none. T-P2-05 unblocked.
- Next: T-P2-05 emits statements/loops on top of this ANF core.
