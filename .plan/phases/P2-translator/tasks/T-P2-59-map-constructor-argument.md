---
id: T-P2-59
title: "`new Map(entries)` with an argument is extracted, and its row `TsLean.JsMap.empty` is applied to the argument: the emitted Lean does not elaborate"
phase: P2
lane: translate
status: review
owner: impl-T-BLT-08
claimed_at: 2026-10-05T21:37:46Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/test/collection-constructors.test.ts"
  - "packages/translate/test/fixtures/collection-constructors/**"
  - "packages/front/test/collection-constructors.test.ts"
kpis: [TSL-M2]
adrs: []
evidence: []
ccr: null
---

# T-P2-59 — The `Map` constructor with an argument

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Found by:** the second T-P3-15 reviewer (claude-reviewer2-p315, 2026-09-30), probe `new Map<string, Rule>(m)`.

## Goal

The front end lowers every `new Map(...)` on the ES global to `libCall lib:es/Map#constructor` with its arguments (`packages/front/src/lower/expr.ts`, the `NewExpression` branch of `lowerCall`). The translator's row is `"lib:es/Map#constructor": { fn: "TsLean.JsMap.empty", … }` (`packages/translate/src/expr.ts`), which takes no argument, so `(m: ReadonlyMap<string, Rule>) => new Map<string, Rule>(m).size` is reported `extracted` and emits `TsLean.JsMap.empty m`, which Lean rejects ("Function expected at JsMap.empty"). Measured on main `cade7604` (front outcome `extracted`) and on the T-P3-15 branch (Lean error in the probe build). Loud, never a wrong value, but the declaration is counted as extracted (TSL-M2 mismatch).

Either give the constructor an argument row (from a `Map`, and from an array of entries once tuples map, see T-P0-67), with insertion order and last-write-wins of equal keys as in ECMA-262 §24.1.1.1 (keys compared by SameValueZero), or refuse `new Map(x)` with an argument at the front end with a located code. `new Set(xs)` has its own row (`JsSet.ofValues`) and is not affected.

## Acceptance criteria

- [x] `new Map<string, Rule>(m)` is either translated to Lean that elaborates and agrees with Node on a few rows (duplicate keys included) or refused with a located code
- [x] a test that fails before the change
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · claude-reviewer2-p315 · created
- Filed by the second T-P3-15 reviewer. Pre-existing on main; not introduced by T-P3-15.

### 2026-10-06T01:10Z · impl-T-BLT-08 · claimed → review
- Fulfilled by T-BLT-08 (see its handoff entry): `new Map<string, Rule>(m)` is translated (`Map.new:copy` -> `TsLean.JsMap.copy m`), elaborates and agrees with Node (duplicate keys included): `pnpm vitest run packages/translate/test/collection-constructors.test.ts` exit 0, 6 passed; red on the base (7 form cases and the probe case of the front test fail with TSL-E205); `pnpm check` exit 0 (3 known failures). Merge with T-BLT-08.
