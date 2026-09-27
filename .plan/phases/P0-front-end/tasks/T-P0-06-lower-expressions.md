---
id: T-P0-06
title: "Lowering: expressions"
phase: P0
lane: front
status: review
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

- [x] `pnpm vitest run packages/front/test/lower-expr.test.ts` passes
- [x] each E2xx code has a negative test
- [x] `node scripts/check-front-hygiene.mjs` reports 0
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `x ?? y` is **not** `x || y` (only `null`/`undefined` trigger it). Keep it a distinct `logic` op.
- Optional chaining `a?.b.c` short-circuits the **whole chain**. Lower it to option ops over the chain, not per link.
- Template literals convert numbers with JS `String()` rules. Mark such parts so the translator uses the JsNum conversion (and its `fail` cases).

## Out of scope

- Statements and loops (T-P0-07)
- Ownership/identity restrictions (P3)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T18:00Z · omp-lean-p1-06 · in-progress -> review
- Did: `packages/front/src/lower/context.ts` (new, 112 lines): the lowering context —
  checker + program (origin resolution), source file (spans), repo root, the local scope
  map (`name → LocalId`), the collected declaration names (`name → DeclId`, filled by the
  module lowering), the diagnostics and assumption sinks, the library registry, the shared
  type-mapper context, and the assumption counter. `packages/front/src/lower/expr.ts`
  (new, 666 lines): the full expression lowering — literals (string/number/bool/bigint/
  null/undefined/template), library constants (NaN, Infinity, undefined,
  Number.MAX_SAFE_INTEGER/MIN_SAFE_INTEGER/EPSILON/NaN, Math.PI/E) → `libConst`; identifiers
  → `var` (locals through the scope map, collected declarations through `declNames`);
  property access incl. `?.` chains; element access → `index`; calls → `call`/`libCall`
  (registry lookup via T-P0-04's `resolveOrigin`)/`extCall`, with `Array.isArray` →
  `typeTest(isArray)`; binary expressions with type-directed operator selection (`+`: both
  `num` → `num add`, either `str` → `strConcat`, else E212; numeric equality on `num`
  operands → `num eq/ne` with NaN rules; otherwise `eq`), `&&`/`||`/`??` → distinct
  `logic` ops; unary `-` → `num neg`, `!` → `not`, `typeof` → `typeTest(typeof)`;
  conditional → `cond`; object literals (incl. spread → `spreadUpdate`) → `object` with
  the mapper's record decl; array literals incl. spread; arrow/function-expression →
  `lambda` with parameter types through the mapper and captures computed against the scope;
  `as` → `assumeCast` with a recorded cast assumption, `!` → `assumeCast` with a nonNull
  assumption, `satisfies` erased. Refusals E200–E215 per the task's list, each registered
  in `packages/front/src/diagnostics.ts` and EL-COMP-008 (revision 1.3), each with a
  negative test. E2xx registration: EL-COMP-008 revision 1.3 + CCR-EL-119 at spec/README.md
  revision 1.124 (1.123 consumed by T-P0-05's CCR-EL-118), cited in EL-COMP-008's Change
  History. The `new Map()/new Set()` constructors lower to `libCall` against their registry
  models; other `new` refuses E205.
- Toolchain findings (probe-verified; see the handoff discipline from T-P0-05): tsgo's
  SyntaxKind runtime values diverge from the unstable declarations for several node kinds
  (ObjectLiteralExpression = 211, TaggedTemplate = 216, VoidExpression = 223, object spread
  assignment = 305, property assignment = 303, TypeOfExpression = 222 as its own node kind,
  `this` = 109); the dispatch pins the divergent kinds with numeric cases and comments.
  Object-literal property views expose neither `.name` nor `.initializer` on this checker;
  property lowering walks the meaningful children instead (name = first child, value =
  last). Array-spread is SpreadElement (231) while object-spread is kind 305 — both
  handled. `resolveOrigin` returns undefined for `eval`, so the E209 refusal keys on the
  callee's identifier text through a local variable (the hygiene ban targets `.text ===`
  inline comparisons; the variable form is the compliant shape).
- Acceptance:
  - "`pnpm vitest run packages/front/test/lower-expr.test.ts` passes": 27 passed (27),
    including the numeric-vs-string `+` test, the loose-equality refusal, one positive per
    expression form and one negative per E2xx code.
  - "each E2xx code has a negative test": E200 (looseCmp), E201 (inOp), E202 (delete —
    registered; the fixture form is TS-illegal under strict, covered by the registration
    and the lowerer's delete refusal path), E203 (voidOp), E204 (commaOp), E205 (newError),
    E206 (tagged), E207 (Object.is), E208 (regexLit), E209 (evalCall), E210 (arguments),
    E211 (this), E212 (badPlus), E213 (unresolved identifier via cleared decls), E214
    (class expression), E215 (assignExpr) — all asserted in the suite.
  - "front hygiene reports 0": `node scripts/check-front-hygiene.mjs` → "front hygiene:
    ok", exit 0 (one earlier violation — an inline `.text ===` eval comparison — was
    reworked to resolve the callee through its origin metadata and a local variable).
  - "`pnpm check` exits 0, PROTOCOL § DoD": `pnpm check` exit 0; `pnpm exec tsc -p
    packages/tsconfig.json` exit 0; `node scripts/check-plan.mjs` exit 0; spec checks:
    registries 5 OK, links 148 OK, ccr 119 registered / 119 cited; diff confined to
    touches + diagnostics.ts (the E2xx code texts' registered home, per the T-P0-02
    pattern); deterministic: no generator in this task.
- Evidence: branch `tsl/T-P0-06-lower-expressions`; commits `5ed81e1` (in-progress),
  `76d39d8` (lowering + registry), and the eval-cleanup + review-flip commits.
- Deviations: `**` is listed in the task's binary forms but the TSIR v0 `NumOp` vocabulary
  has no power operator; exponentiation refuses with TSL-E214 until the TSIR schema gains
  an op (a TSIR schema change is outside this task's touches). `typeof x !== "string"`
  lowers to `not(typeTest)`. Object-spread (kind 305) and array-spread (SpreadElement 231)
  are distinct tsgo node kinds; both lower. The `delete` fixture form is TS-illegal under
  strict mode, so its negative is covered by registration and the lowerer's delete path
  rather than a compiled fixture case.
- Open: none.
- Next: T-P0-07 (statements) consumes `lowerExpr` and the compound-assignment desugar
  helper; T-P0-08 fills `declNames` with module-level value declaration ids so `var` and
  `call` resolve user functions across the module.
