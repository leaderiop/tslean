---
id: T-P0-60
title: "`a ** b` is lowered as floor division (`floorDiv`): a miscompilation and a false BOUNDED"
phase: P0
lane: front
status: dropped
owner: null
claimed_at: null
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/**"
  - "packages/translate/test/**"
  - "packages/cli/test/smt-differential.test.ts"
kpis: [TSL-S2, TSL-S8]
adrs: []
evidence: []
ccr: null
---

# T-P0-60 — `a ** b` is lowered as floor division

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** critical-path
> **Found by:** omp-smt-2 while working on T-PS-15 (2026-09-30).

## Goal

`a ** b` never lowers to `{ k: "num", op: "floorDiv" }`. It lowers to what `Math.pow(a, b)` lowers to (the `lib:es/Math#pow` libCall, whose facade row is exact for safe integer bases and non-negative exponents and fails `unsupported` otherwise, T-P2-20), or it is refused with a located TSL-E2xx diagnostic.

## Why (measured on main eb0ce5f)

`packages/front/src/lower/expr.ts`, the arithmetic branch of the binary lowering, accepts `SyntaxKind.AsteriskAsteriskToken` and picks the op with

```ts
operator === SyntaxKind.PercentToken ? "mod" : "floorDiv"
```

so `**` falls through to `"floorDiv"`. `floorDiv` is the spec 006 §3.1 floor division (`Math.floor(a / b)`), which the translator emits as `TsLean.JsNum.floorDiv` and the SMT encoder as `numFloorDiv`. Consequences:

- **Miscompilation (Lean):** `2 ** 3` is 8 in JavaScript and `floorDiv 2 3 = 0` in the emitted Lean. A theorem about a function that uses `**` is a theorem about a different function.
- **False BOUNDED (SMT):** `//@ ensures __result === 0` over `export function pow(a: number): number { return 2 ** 3 }` is BOUNDED on main (`solveQueries`, depth 3); Node returns 8.

No other front-end path produces `floorDiv` today (the "recognized `Math.floor(a / b)`" of spec 006 §3.1 is not lowered as such by the new front-end), so every `floorDiv` in extracted TSIR comes from `**`.

## Instructions

1. Lower `**` to the `Math.pow` libCall (same model id and argument order), or refuse it (TSL-E212 family) if the libCall cannot carry an operator origin. Do not keep `floorDiv` for it.
2. Tests: a front lowering test (`2 ** 3` is not `floorDiv`), a translator test, and the SMT differential harness shape `pow` above (it must not be BOUNDED; with the libCall it is `unknown` until the SMT encodes `Math.pow`).
3. Regenerate goldens only if a corpus fixture uses `**` (check first: `grep -rn '\*\*' fixtures/`).

## Acceptance criteria

- [ ] no `**` lowers to `floorDiv` (test)
- [ ] the `pow` shape is not BOUNDED (harness)
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30T01:30Z · omp-smt-2 · created
- Measured with a probe on the T-PS-15 worktree (base eb0ce5f): `pow` spec → `bounded`, Node `pow(0) === 8`. Filed rather than fixed: `packages/front/src/lower/expr.ts` is outside T-PS-15's touches and in the lowering area of the in-flight front tasks (T-P0-52, T-P0-58).

### 2026-09-30 · omp-reviewer · todo → dropped (absorbed by T-P0-52)
- T-P0-52 (merged in the same `plan(merge)`) refuses `a ** b` with `TSL-E214` in `lowerBinary` (`packages/front/src/lower/expr.ts`), instruction 1's "or refuse it": no `**` lowers to `floorDiv` (front test `power` in `lower-stmt.test.ts`), and `**=` is refused `TSL-E214` too. Reviewer probe on the rebased branch: `pow` (`2 ** 3 + a`) and `powAssign` are `refused`, so they are absent from the TSIR program and never reach `solveQueries` (no BOUNDED). Modelling `**` is T-P0-62 (the `Math.pow` libCall route of instruction 1 is recorded there).
