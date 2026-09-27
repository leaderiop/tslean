---
id: T-P0-06
title: "Lowering: expressions"
phase: P0
lane: front
status: claimed
owner: omp-lean-p1-06
claimed_at: 2026-09-27T15:00Z
size: L
priority: critical-path
depends_on: [T-P0-05]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/fixtures/expr/**"
  - "spec/components/008-tsl-diagnostics.md"
kpis: [TSL-M3, TSL-C1]
adrs: [ADR-EL-003]
evidence: [EV-02]
ccr: CCR-EL-119
---

# T-P0-06 — Lowering: expressions

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** critical-path
> **Depends on:** [T-P0-05](T-P0-05-type-mapper.md)
> **Unblocks:** [T-P0-07](T-P0-07-lower-statements.md), [T-PS-02](../../PS-smt/tasks/T-PS-02-spec-annotations.md)

## Goal

Every TS expression form in the outline lowers to a typed TsirExpr with resolved references, **type-directed operator selection** (numeric vs string `+`), short-circuit logic preserved, and `as`/`!` recorded as assumption casts. Unsupported forms produce `TSL-E2xx` refusals.

## Why

This is the core of replacing positional, name-guessing lowering (89 positional reads, 294 string kind comparisons in the legacy extractor; EV-02) with typed-AST lowering (ADR-EL-003). Type-directed `+` is required for soundness: JS `+` is either addition or concatenation, decided by runtime types that TS types approximate.

## Read first

- [TSIR outline › Expressions](../../../reference/TSIR-v0-outline.md)
- [JsNum semantics](../../../reference/JSNUM-semantics.md) (which numeric ops exist)
- `src/extract.ts` `expr()` (≈ lines 1511–2079, to understand what the corpus needs, not to copy)

## Deliverables

- `context.ts`: a lowering context (checker, sf, local scope map `name → LocalId`, the diagnostics sink, the assumption sink, the registry, the type mapper)
- `expr.ts`: literals (string/number/bool/bigint/null/undefined/template), **library constants** (`NaN`, `Infinity`, `undefined`, `Number.MAX_SAFE_INTEGER`, `Math.PI`…) → `libConst` nodes (review I10), identifiers → `var` (LocalId or DeclId via symbol), property access (incl. `?.`), element access → `index`, calls → `call`/`libCall`/`extCall` via origin + registry, binary (`+ - * / % **`, comparisons, `===`/`!==`, `&&`/`||`/`??`), unary (`-`, `!`, `typeof`), conditional, object literal (incl. spread) → `object`/`spreadUpdate`, array literal (incl. spread), arrow functions/function expressions → `lambda` with captures, `as`/`satisfies`/`!` → `assumeCast` (satisfies is erased), `Array.isArray`/`typeof x === "…"`/`x._tag === "…"` → `typeTest`
- refusal codes E200–E230 (e.g. `==` loose equality, `in`, `delete`, `void`, comma operator, `new` except registered constructors (`Map`, `Set`), tagged templates, `Object.is`, regex literals, `eval`, `arguments`, `this` outside methods)
- tests: one per form, plus a numeric-vs-string `+` test and a loose-equality refusal test

## Instructions

1. Always read the node's type with `checker.getTypeAtLocation` (batched per function) and map it with the type mapper; attach it to every TsirExpr.
2. `+`: both operands `num` → `num add`; either `str` → `strConcat` (numbers converted per the JsNum `String()` row); anything else → refuse (no implicit coercion in v0).
3. `===`: lower to `eq`; operand-type restrictions (primitives only) are enforced in P3 (T-P3-03). Here, just carry the types.
4. Calls: resolve the callee's origin (T-P0-04). A user function → `call`. A registry hit → `libCall` with the receiver. A package/lib symbol not in the registry → `extCall` + an external entry. An unresolvable callee → refuse E050.
5. Captures: compute free variables of lambdas against the scope map; record them in `captures`.
6. Compound assignment and `++`/`--` are desugared here into `assign` + `num add/sub` (so the checked-arithmetic `fail` applies). Numeric `===`/`!==` on `num` operands lowers to `num eq/ne` (NaN rules); `eq` is used only for non-numeric primitives (review I10).

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/lower-expr.test.ts` passes
- [ ] each E2xx code has a negative test
- [ ] `node scripts/check-front-hygiene.mjs` (added by T-P0-EXIT; until then, the three greps from EV-02 run on `packages/front/src/lower`) reports 0
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `x ?? y` is **not** `x || y` (only `null`/`undefined` trigger it). Keep it a distinct `logic` op.
- Optional chaining `a?.b.c` short-circuits the **whole chain**. Lower it to option ops over the chain, not per link.
- Template literals convert numbers with JS `String()` rules. Mark such parts so the translator uses the JsNum conversion (and its `fail` cases).

## Out of scope

- Statements and loops (T-P0-07)
- Ownership/identity restrictions (P3)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
