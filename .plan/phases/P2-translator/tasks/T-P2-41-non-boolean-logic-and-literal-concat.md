---
id: T-P2-41
title: "Extracted `&&`/`||`/`!` on numbers and a string concatenation with a number literal emit Lean that does not elaborate"
phase: P2
lane: translate
status: claimed
owner: omp-translate-40
claimed_at: 2026-09-30T19:00Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/truthiness.test.ts"
  - "packages/translate/test/fixtures/truthiness/**"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null
---

# T-P2-41 — Non-boolean logic and number-literal concatenation do not elaborate

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Found by:** the T-P0-52 review (omp-reviewer, 2026-09-30), operator audit.

## Goal

Every `extracted` declaration that uses `&&`, `||` or `!` on a non-boolean operand, or concatenates a string with a number-literal-typed part, either emits Lean that elaborates and agrees with Node, or is refused by the translator with a located `TSL-E5xx` (never a Lean build failure).

## Why (measured on `tsl/T-P0-52-for-update-crash`, reviewer probe harness, real Lean)

Loud today (the Lean does not elaborate), never silent:

- `(a: number, b: number) => a || b`, `a && b` emit `return (a || b)` over `TsLean.JsNum`: "Application type mismatch … expected Bool". `(a: number) => !a` likewise. JavaScript's `ToBoolean` of a number (`0`, `-0`, `NaN` are falsy) has no emission.
- `let s = "v"; s += 1` (and `"x" + 1`) lowers to `strConcat [s, lit 1]` whose part type is `lit`, not `num`, so `expr.ts` appends the `JsNum` term to a `JsString` without `JsNum.toJsString`: "Application type mismatch". A `number`-typed part (`s += a`) is converted and agrees with Node (`"v12"`).

## Instructions

1. `strConcat`: treat a part whose type is a number literal like a `num` part (`JsNum.toJsString`), and a boolean/`null`/`undefined` literal part by its JavaScript `ToString` (or refuse it, cf. T-P0-51).
2. `logic`/`not` on a non-`bool` operand: emit `ToBoolean` for the operand types the model has (`JsNum`: falsy iff `0` or `nan`; `JsString`: falsy iff empty; an option: falsy iff none, and of its payload), keeping `&&`/`||` value-returning (`a || b` returns `a`, not `true`); otherwise refuse with `TSL-E500`.
3. Node-vs-Lean rows: `0 || 5` = 5, `NaN || 5` = 5, `3 || 5` = 3, `0 && 5` = 0, `3 && 5` = 5, `!0`, `!NaN`, `!2`, `"x" + 1`, `s += 1`.

## Acceptance criteria

- [ ] the rows above agree with Node in the real Lean compiler, or the declarations are refused by the translator (test)
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · omp-reviewer · created
- Probe (T-P0-52 review): `orTruthy`, `andTruthy`, `notNum`, `strMinusAssign` extracted, then failed to elaborate; `strPlusAssign` (`s += a`, `a: number`) agreed with Node.
