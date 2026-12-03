---
id: T-P0-61
title: "Assignments and `++`/`--` at a value position, `**=` and logical assignments stay TSL-E215"
phase: P0
lane: front
status: in-progress
owner: wf39-impl-T-P0-61
claimed_at: 2026-12-03T14:11:27Z
size: M
priority: normal
depends_on: [T-P0-52]
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/test/lower-stmt.test.ts"
  - "packages/front/test/fixtures/stmt/**"
  - "packages/translate/test/fixtures/loops/input.ts"
  - "packages/translate/test/loops.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: CCR-EL-283
---

# T-P0-61 — Updates at a value position

> **Status:** `todo` · **Size:** M · **Lane:** front · **Found by:** T-P0-52 (omp-front-58, 2026-09-30).

## Goal

T-P0-52 lowers an assignment, `+=`/`-=`/`*=`/`/=`/`%=` and `++`/`--` whose value is DISCARDED (a statement, a `for` initialiser or update, a comma list there). What remains `TSL-E215`: the same forms at a value position (`const y = x++`, `xs[i++]`, `return ++n`, `while ((k -= 1) > 0)`), `**=` (needs `**`, T-P0-62), and the logical assignments `&&=`, `||=`, `??=`.

## Instructions

1. Lower a value-position update by hoisting it into statements before the enclosing statement ONLY when that keeps JavaScript's evaluation order exactly (the update is the whole initializer / whole returned value / whole right-hand side, or every operand evaluated before it is pure); refuse otherwise. Postfix yields the old value (`let tmp = x; x = x + 1`), prefix the new one.
2. `x ??= e` is `if (x === undefined|null) x = e` (short-circuit: `e` evaluated only then); `&&=`/`||=` likewise on the truthiness the model has (booleans only unless ToBoolean is modelled).
3. Node-vs-Lean rows for each admitted form, including a fraction, NaN and ±Infinity operand.

## Acceptance criteria

- [ ] every admitted form has a real-Lean `#guard` row against a fresh Node run; every refused form a negative test
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
