---
id: T-P6-543
title: "A constant read on an import cycle has no value yet, and Lean gives it one"
phase: P6
lane: front
status: claimed
owner: obj-O1
claimed_at: 2026-12-28T18:30Z
size: M
priority: critical-path
depends_on: [T-P6-539]
human_gate: null
touches:
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/lower/load-order.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/import-cycles.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/translate/src/funs.ts"
  - "spec/changes/CCR-EL-542.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-543 — A constant read on an import cycle has no value yet

> **Filed 2026-12-28T18:28Z under PROTOCOL §16** by obj-O1-rev-262, found with the option programs of T-P6-542.

## Goal
A constant whose initialiser reads another module's constant before that module gave it a value is refused, as within one module.

## Why
A false result on main, without a warning. With `"module": "commonjs"`:

```ts
// a.ts
import "./b"
export const a: number = 1
// b.ts
import { a } from "./a"
export const b: number = a
export const g = (): number => b
// m.ts
import { a } from "./a"
import { g } from "./b"
export const h = (): number => a - a + g()
```

Node gives `NaN` for `h()`: `b` is `undefined`, for `b.ts` runs before `a.ts` reaches its constant. All four declarations are translated, and Lean gives 1. As ES modules the same files do not load when `a.ts` is reached first (`ReferenceError: Cannot access 'a' before initialization`), and they are accepted as well.

`TSL-E502` refuses this within one module (T-OUT-18). `TSL-E511` refuses a cycle of the Lean imports, and the import of `a.ts` is not one: nothing of `a.ts` names `b.ts`. The comment at `packages/translate/src/funs.ts:263` says that a declaration of another module is never in a dead zone, which holds only without a cycle.

## Instructions
1. The cycle is one of the module graph as JavaScript loads it, side-effect imports, re-exports and refused declarations included; an import that is only of types is none, unless `verbatimModuleSyntax` keeps it.
2. Refuse a constant that reads a value of another module on such a cycle, directly or through a function that its initialiser calls. A read inside a function that runs later is no such read.
3. CommonJS and ES modules alike: the value is `undefined` in one, the load fails in the other.

## Acceptance criteria
- [ ] The program above is refused, with both kinds of modules, a row each, red on main
- [ ] A cycle whose constants read nothing of the other module is still accepted, a row
- [ ] Nothing is newly refused in the fixtures and the libraries without a cause: counted
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
