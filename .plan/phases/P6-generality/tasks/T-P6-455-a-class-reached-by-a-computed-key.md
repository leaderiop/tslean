---
id: T-P6-455
title: 'A method is replaced through a key the code computes, and the read stays proven: `h[k][c].make = () => 2` with `k` = "__proto__" and `c` = "constructor" at run time'
phase: P6
lane: front
status: claimed
owner: obj-O6
claimed_at: 2026-12-28T01:19Z
size: S
priority: critical-path
depends_on: [T-P6-321]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/computed-key-of-a-class.test.ts"
  - "packages/front/test/module-state-doubt.test.ts"
  - "packages/front/test/module-state-chosen-this.test.ts"
  - "packages/front/test/fixtures/module-state-doubt/**"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-482
---

# T-P6-455 — a key that nobody knows can be any string

> **Filed 2026-12-28T01:19Z under PROTOCOL §16** by obj-O6-rev-382, on the coordinator's order. a6d5d3ccf06a634c7 suspected it from the code of T-P6-321. An edge of T-P6-316.

## Goal
In code the model does not run, a key that is not known as a constant can be any string, `__proto__` and `constructor` too. That holds for a read and for a write.

## Why
```ts
const k: string = ["__", "proto", "__"].join("")
const c: string = ["constr", "uctor"].join("")
class C { readonly v: number; constructor(v: number) { this.v = v } static make(): number { return 1 } }
type Any = { [key: string]: { [key: string]: { make: () => number } } }
export const evil = (h: object): void => { const q: any = 1; void q; (h as unknown as Any)[k]![c]!.make = () => 2 }
export const go = (f: (x: object) => void): void => { const q: any = 1; void q; f(new C(1)) }
export const read = (): number => C.make()
```
A client calls `go(evil)`: `read()` goes from 1 to 2 in Node, and `read` is extracted and emitted. Programs of this form were run on main (e3a78a830) and on the head of T-P6-321 (43ec8f913).
`refusals` doubts a class that an instance leads to only where some code reads a prototype (`prototypes`), and `computedKey` does not say that for a key it does not know. T-P6-321 closes the two forms that name it, `h["__proto__"]` and `Object.getPrototypeOf(h)`.

Twelve forms are false on 43ec8f913:
- `h[k]`, `k` a string; a template with a computed part as the key; a loop variable as the key; `Object.assign(h[k]![c]!, { make })`
- a key whose type a cast claims: a number, a symbol, `"a" | "b"`
- `h[c].make = …` in one step: a computed "constructor" leads to the class without the prototype
- patterns: `const { [k]: p } = h`; a key claimed to be a number; `const { ["__proto__"]: p } = h`, a literal; `({ [k]: p } = h)`

## Read first
- `packages/front/src/lower/module-init.ts`: `computedKey`, the `BindingElement` case of `scan`, `writesTarget`, `exposed` in `refusals`
- EL-COMP-005 §2.1
- T-P6-407, which changes `computedKey`: a type never ends the question. Agree on one shape with a6d5d3ccf06a634c7. T-P6-449 changes the scan of a pattern

## Instructions
1. One rule for a key, not a case for each form: it is known only by its value in the source, never by its type. A key that is not known counts for all that any string can name.
2. It holds for a read and for a write: in brackets, in a pattern of a declaration, a parameter and an assignment, through `Reflect`, `Object.defineProperty` and `defineProperties`, a spread, and a key from `Object.entries`, `Object.keys` or `for…in`.
3. Rows: the twelve forms and each route of 2, with the caller in the module and with a client that makes the call, each refused or stated as right; controls beside them that stay accepted.

## Acceptance criteria
- [ ] The rows of instruction 3 have their verdicts, the false ones red before
- [ ] Hand-applied mutants are killed
- [ ] `node scripts/compare-outputs.mjs --base <base>`: each lost declaration explained; the 44 that T-P6-321 gained are looked at by name
- [ ] EL-COMP-005 §2.1 states the rule, and no text names the hole as open any more
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T01:19Z · obj-O6-rev-382 · filed and claimed for obj-O6
- Author: a7fb9eca0ca867727, on top of tsl/O6-O5-landing. Review: a4acaf9379d5cf3d7. The programs of the reviewer become rows.
