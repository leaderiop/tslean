---
id: T-P6-64
title: "A `const` holding a fallible `&&`/`||` VALUE over a union, tested later (`const u = x && (s || f(n)); if (u)`), builds in Lean"
phase: P6
lane: translate
status: claimed
owner: wf94-impl-T-P6-64
claimed_at: "2026-12-16T10:47:43Z"
size: S
priority: normal
depends_on: [T-P6-61]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/union-value-binding-type.test.ts"
  - "packages/translate/test/fixtures/union-value-binding-type/**"
  - "packages/translate/test/mutation-expr-s03.test.ts"
  - "packages/translate/test/mutation-expr-s07.test.ts"
  - "packages/translate/test/union-logical-if-decidable.test.ts"
  - "packages/translate/test/truthiness.test.ts"
  - "packages/translate/test/option-truthiness-if.test.ts"
  - "lean/TsLean/Examples/EmittedLoops.lean"
kpis: []
adrs: []
evidence: []
---

# T-P6-64 — a stored fallible union `&&`/`||` value builds in Lean when tested

## Goal
`const u = x && (s || boomN(n)); if (u) return 1` with `x, s: string | number` translates to Lean that builds and agrees with Node.

## Why
Found by the T-P6-61 implementer (wf89-impl-T-P6-61). The value form binds `let and_N ← if … then do … else do …` with no type; the source `const` becomes `let u := and_N`, and the later `if (match u with | .string v => … | .number v => …) then` fails `failed to synthesize Decidable (match u with …)`: Lean has not inferred `and_N`'s type when it elaborates the `match` against `Prop`. The function is `emitted`, so its whole module stops building. T-P6-61 fixed the direct test of the bound name (`if (x && (s || boomN(n)))`) by ascribing the test `Bool` in `emitTest`; a test of a source variable is not a bound name and is not covered (T-P6-61 keeps every other emission byte-identical).

## Read first
- `packages/translate/src/expr.ts`: `valueLogic` (the `let and_N ← if …` binding, `bindMonadic`), `emitTest` / `conditionOf` (T-P6-61's ascription).
- `packages/translate/src/stmt.ts`: the `const` / `let` declaration emission.
- T-P6-61's handoff (`.plan/phases/P6-generality/tasks/T-P6-61-union-logical-value-if-decidable.md`).

## Deliverables
1. The fix at the root: the value form's `←` binding carries its Lean type (`let and_N : <T> ← if …`), or the declaration of the `const` does, so every later reader (an `if`, a `switch`, `===`) elaborates against a known type. Any text change to other tests' assertions (e.g. `packages/translate/test/mutation-expr-s07.test.ts`) is amended into `touches` per PROTOCOL §6.3.
2. Fixture rows: the stored `&&` and `||` shapes, a `while` test over the stored value, each built in real Lean and agreeing with Node on a grid over every union member and the throwing path.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/union-value-binding-type.test.ts` passes, with the Lean probe running; it fails on main.
- [ ] `pnpm check` exits 0 (merge train §9.1).

## Pitfalls
- Don't change the truthiness form T-P6-50 landed, nor T-P6-61's ascription rows.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-16 wf89-impl-T-P6-61: filed
- Filed from the T-P6-61 implementer's probe (`pValueLet`, reproduced after T-P6-61's fix: `Decidable (match u with …)`).
