---
id: T-P6-407
title: "A number, a depth or a member name is read off a literal type, which a cast or a type predicate can claim of any other value"
phase: P6
lane: front
status: claimed
owner: obj-O9
claimed_at: 2026-12-27T15:00Z
size: M
priority: normal
depends_on: [T-P6-352]
human_gate: null
touches:
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/panic-written-values/**"
  - "packages/tsir/src/builtins/throws.ts"
  - "packages/tsir/test/built-ins-that-cannot-throw.test.ts"
  - "packages/front/src/effects.ts"
  - "packages/front/test/built-ins-that-cannot-throw.test.ts"
  - "packages/front/test/known-values-agree.test.ts"
  - "packages/front/test/literal-union-keyed-record-access.test.ts"
  - "packages/tsir/src/builtins/external-operands.ts"
  - "packages/tsir/src/written-value.ts"
  - "packages/tsir/src/index.ts"
  - "packages/tsir/test/written-value.test.ts"
  - "packages/tsir/test/external-operands.test.ts"
  - "packages/front/src/lower/claimed-results.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/expr/constant-value.ts"
  - "packages/front/src/external-reads.ts"
  - "packages/front/test/value-of-a-claimed-literal.test.ts"
  - "packages/front/test/fixtures/value-of-a-claimed-literal/**"
  - "packages/front/test/claimed-element-types.test.ts"
  - "packages/front/test/fixtures/claimed-element-types/**"
  - "packages/front/test/external-lossy-arguments.test.ts"
  - "packages/front/test/fixtures/external-lossy-arguments/**"
  - "packages/translate/src/external-operands.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/expr/ext-call.ts"
  - "packages/translate/src/expr/declared-types.ts"
  - "packages/translate/src/expr/tags.ts"
  - "packages/translate/test/claimed-element-types.test.ts"
  - "packages/translate/test/fixtures/claimed-element-types/**"
  - "packages/translate/test/external-lossy-arguments.test.ts"
  - "packages/translate/test/fixtures/unsound-programs/src/l0*.ts"
  - "packages/translate/test/fixtures/false-theorems/**"
  - "packages/translate/test/support/false-theorems.ts"
  - "packages/translate/test/recorded/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - "spec/changes/CCR-EL-443.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-443
---

# T-P6-407 — a value is taken from what the program computes, never from a type

> **Filed 2026-12-27 under PROTOCOL §16** by obj-O9, from its three lines under O1 (found in the audit of T-P6-322).

## Goal
Where the translation needs the value of an expression, it takes it from what is written there (a literal, or a constant whose initialiser is one), and never from the type of the expression.

## Why
A cast or a type predicate gives a value a literal type that it does not have. Three places read the value off the type, and each gives a false result:
```ts
Math.sin((200 / 7) as 0.5) === Math.sin(0.5)          // false in Node, proved in Lean
function isHalf(x: number): x is 0.5 { return x !== 0 }
export const sine = (x: number): boolean => (isHalf(x) ? Math.sin(x) === Math.sin(0.5) : true)
// false in Node at 200 / 7; Lean proves that it never is, and no assumption is stated
const r = xs.flat((one() + 1) as 1); typeof r[0]      // "number" in Node, not in Lean
const PUSH = str("push") as "at"; LIST[PUSH](7)       // LIST.length is 2 in Node, 1 in Lean
```

## Read first
- `writtenNumber`, `judgeType` (its case `lit`) in `packages/tsir/src/builtins/external-operands.ts`; `countedDepth` in `claimed-results.ts`; `computedKey` in `module-init.ts`; `constantKeyValue` in `expr/constant-value.ts`, which already follows this rule for keys
- T-P6-322: `known` in `packages/tsir/src/builtins/throws.ts` and `constInitialisers` in `packages/front/src/effects.ts`, on its branch

## Instructions
1. List, with the type checker, every place in `packages/front`, `packages/translate`, `packages/smt` and `packages/tsir` that reads a value out of a type (number, string and boolean literal, unique symbol, enum member, length of a tuple, template literal type). Judge each: is the type claimed or computed there? The table goes in the handoff.
2. One answer to "the value this expression is known to have", used by all of them.
3. Count the existing programs whose output changes. Keep every one whose value the program computes.

## Boundary
What a predicate may claim of a record type is T-P6-401 (obj-O1). This task has no rule about predicates or casts.

`touches` overlaps files that other owners hold (`external-operands.ts`, `claimed-results.ts`, `module-init.ts`, `constant-value.ts`). The coordinator gave the slice with these files. On 2026-12-27 no branch of a holder changed the functions named above (branches O5-built-by-calls, O6-slice-3, O7-repeated-types and T-P6-371 compared); it is checked again before the merge.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/value-of-a-claimed-literal.test.ts packages/translate/test/unsound-programs.test.ts packages/translate/test/false-theorems.test.ts packages/tsir/test/written-value.test.ts` → exit 0, red before the fix
- [ ] The programs of *Why* are refused, or give in Lean what Node gives
- [ ] Hand-applied mutants of the changed rules are killed
- [ ] The table of instruction 1 and the count of instruction 3 are in the handoff

### 2026-12-27T21:30Z · obj-O1-rev-401 · plan amendment (PROTOCOL §6.3)
- `touches`: the panic sweep, and a small fixture of a `let` that is written again. No fixture reached the two reads of `isWrittenAgain`, so `lower-panic-fixtures.test.ts` was red.
