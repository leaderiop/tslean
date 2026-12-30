---
id: T-P6-732
title: "A variable that has no value yet is undefined, and the model says null"
phase: P6
lane: translate
status: claimed
owner: obj-O9
claimed_at: 2026-12-30T21:03Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/block-end.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/effect.ts"
  - "packages/translate/src/expr/call.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/test/unassigned-local.test.ts"
  - "packages/translate/test/fixtures/unassigned-local/**"
  - "packages/translate/test/mutation-stmt-pure.test.ts"
  - "packages/translate/test/stmt.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-732.md"
  - "packages/translate/src/types.ts"
  - "packages/translate/test/recorded/**"
  - "vitest.config.ts"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-732
---

# T-P6-732 — A variable that has no value yet

> **Filed 2026-12-30 under PROTOCOL §16** (O9) by obj-O9 on the coordinator's order. Found by the census of T-P6-685.

## Goal
A read of a place that may have no value yet gives what Node gives, `undefined`, or the declaration is refused with the reason. No assumption stands for it: the source shows it.

## Why
A false theorem today, and TypeScript reports no error:
```ts
export const f = (n: number): number => { let a!: number | null
if (n > 0) a = null
return a === null ? 7 : 8 }
```
Node gives 7, 8, 7, 8 for `n` = 1, 0, 2, -3, the model 7 each time. `emitStmt` starts every `let` of an option type at `none`, also where `none` stands for `null` only (`"none": "null"`); a `let a!: null` starts at the unit value and is wrong too (Node 8, model 7); `typeof a === "undefined"` on a `string | null` gives 8, Node 7. Without the `!` the error is TS2454, which a `@ts-ignore` silences.

## Instructions
1. A census first, each place with the value of Node and of the model: a local, a closure, a module `let`, `var`, a loop body that starts again, a `switch`, a `try`, a class field with `!`; the types with and without `null` (`number`, a text, a boolean, a record, a list); read by `===`, `==`, `typeof`, `??`, truthiness, a template, `JSON.stringify`.
2. A read that provably comes after a write stays as it is. One that may come first gives Node's `undefined` where the type holds it apart from `null`, or is refused with the reason.
3. Say what each of the two costs in the real programs and the fixtures before choosing.

## Acceptance criteria
- [ ] The programs above are refused with a code and a place, or have the value of Node; each has a row that was red before
- [ ] Every combination of the census that is accepted has the value of Node
- [ ] The price in the real programs is written down, before and after
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T21:03Z · obj-O9 · filed, claimed
- Branch `tsl/T-P6-732`, on main. The census first.
