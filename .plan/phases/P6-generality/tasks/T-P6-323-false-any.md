---
id: T-P6-323
title: "A bigint literal, `const m: Map<K, V> = new Map()` and an unannotated `let x;` are refused as `any` (TSL-E100)"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2026-12-31T15:59Z
size: M
priority: normal
depends_on: [T-P6-361]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/lower/expr/lib-call.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/expr/var.ts"
  - "packages/front/src/lower/expr/narrowing.ts"
  - "packages/front/test/false-any.test.ts"
  - "packages/front/test/fixtures/false-any/**"
  - "packages/front/test/any-typed-boundaries.test.ts"
  - "packages/translate/test/false-any.test.ts"
  - "packages/translate/test/fixtures/false-any/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/provenance/**"
  - "vitest.config.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-790.md"
  - "packages/front/src/lower/expr/absentable.ts"
  - "packages/front/test/fixtures/any-typed-boundaries/**"
  - "packages/front/test/adapter-async.test.ts"
  - "packages/front/test/fixtures/adapter-async/**"
  - "packages/front/test/number-literal-unions.test.ts"
  - "packages/front/test/fixtures/number-literal-unions/**"
  - "packages/front/test/literal-or-record-union.test.ts"
  - "packages/front/test/primitive-or-record-union.test.ts"
  - "packages/front/test/fixtures/primitive-or-record-union/**"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - ".reports/tsl/census/generality/**"
  - "packages/front/test/fixtures/construct-coverage/rows/expressions.ts"
  - "spec/components/016-construct-coverage.md"
  - "docs/unsupported-features.md"
  - "packages/translate/test/name-capture.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-790
---

# T-P6-323 — A bigint literal, `const m: Map<K, V> = new Map()` and an unannotated `let x;` are refused as `any` (TSL-E100)

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
A type is `any` only where the checker says the value really is.

## Why
`literalValue` forgets bigint (`naming.ts:543`). The `any` of `new Map()` comes from the default type arguments in the library file, while the place it is assigned to has the exact type. 24 refused declarations wait for this rule and 130 for it with others.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 2.3 and 4.5 stage B
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/front/src/types/naming.ts`
- `packages/front/src/types/map-type.ts`
- `packages/front/src/lower/expr.ts`

## Instructions
1. `return 1n`: a bigint literal has a literal type and a Lean value.
2. An expression whose own type is `any` from a library default takes the contextual type of its place, when TypeScript itself would infer it there; a written `any` is not touched.
3. `let x;` takes the control-flow type of each read.

## Acceptance criteria
- [ ] the three forms extract and equal Node
- [ ] `const m: Map<string, number> = JSON.parse(s)` is still refused
- [ ] `npx vitest run packages/front/test/false-any.test.ts packages/translate/test/false-any.test.ts` → exit 0, red before the change
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/lit.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.

### 2026-12-31T15:59Z · obj-O5 · todo → claimed
- Branch `tsl/T-P6-323`, on the head of T-P6-265, which changes the same type mapper.
- All three forms are still refused on the code of today (a probe of 37 functions). `touches` narrowed to what they need: `naming.ts` and `expr/lit.ts` are not among it.
- Arithmetic, `<` and `switch` on a `bigint` (TSL-E212, E235) are not of this task: only the literal is.

### 2026-12-31T16:24Z · obj-O5 · touches
- Four test files kept the refusal of a bigint literal or of `let y;`; their rows change with the rule. `absentable.ts`: `c ? null : new Map()` was refused as an index read (TSL-E246) with `noUncheckedIndexedAccess` on.

### 2026-12-31T17:14Z · obj-O5 · touches
- `primitive-or-record-union.test.ts` kept `1n | Opts` refused (TSL-E103); it is `bigint | Opts` now.

### 2026-12-31T18:08Z · obj-O5 · touches
- `lower-panic-sweep.ts` (shared with T-P6-327 and T-P6-265, local lines): the fixture of this task becomes a target.

### 2026-12-31T18:31Z · obj-O5 · touches
- The generality census: four declarations of std-semver and tempo are no longer refused as `any`.

### 2026-12-31T18:35Z · obj-O5 · touches
- The coverage samples `return 2n` and `a === 2n`, the row `BigIntLiteral` of spec 016 (one cell; T-P6-786 has another cell) and the page for users showed a bigint literal as refused (found by a868d9042a7000864; allowed by the coordinator).

### 2026-12-31T19:18Z · obj-O5 · touches
- The test of invented names read the tail of a hexadecimal numeral (`0xff`, which a bigint literal now gives) as a name; its tokenizer reads the numeral whole.
