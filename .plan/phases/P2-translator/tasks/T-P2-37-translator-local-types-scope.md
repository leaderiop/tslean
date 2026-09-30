---
id: T-P2-37
title: "The translator's declared-type table of locals outlives the block that declared the local"
phase: P2
lane: translate
status: claimed
owner: omp-translate-40
claimed_at: 2026-09-30T14:00Z
size: S
priority: normal
depends_on: [T-P2-32]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/local-types-scope.test.ts"
  - "packages/translate/test/fixtures/local-types-scope/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-37 — Scope the translator's `ctx.locals`

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Found by:** T-P0-54 (omp-front-54, 2026-09-29), audit of the name-keyed tables (the front-end half is T-P0-54). Not fixed there: `stmt.ts` belongs to the in-flight T-P2-32.

## Goal

The declared type the translator reads to narrow a local (`EmitContext.locals`, `narrow` in `expr.ts`) is the type of the binding in scope at the read, never of a binding that shadowed it in an inner block that has ended.

## Why

`ctx.locals` is one function-wide `Map<name, type>`: `emitStmt` sets it at each `let` (`stmt.ts`), `emitForOf` at each loop binding, and nothing restores it when the block ends. After an inner `const x = 5` that shadows a parameter `x: number | undefined`, a later read of the parameter narrowed to `number` finds the inner `num` type, `narrow` does nothing, and the emitted `JsNum.add x 1` applies to an `Option JsNum` (probe, via the real pipeline):

```ts
export function shadowNarrow(x: number | undefined): number {
  if (x === undefined) return 0
  if (x > 100) {
    const x = 5
    return x
  }
  return x + 1
}
```

extracts, and Lean rejects the emitted body (`Application type mismatch`). The opposite shadowing (an inner option over an outer number) emits `x.getDM …` on a `JsNum`. Both are loud today; a union variant narrowing over a stale type could select the wrong accessor.

## Instructions

1. Save and restore `ctx.locals` around every nested statement list (`if` arms, loop bodies, `switch` cases, `try` blocks) and lambda body, mirroring EL-COMP-005 §5.1.
2. Regression test: the probe above builds in Lean and agrees with Node (`#guard` for `undefined`, 3, 200).

## Acceptance criteria

- [ ] the probe builds and its `#guard`s hold (fails on `main` at T-P0-54)
- [ ] `node scripts/gen-corpus-lean.mjs --check` (byte-identical, or each change explained)
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
