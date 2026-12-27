---
id: T-P6-440
title: 'A function that a built-in keeps (`fs.push(f)`, `m.set("a", f)`) is taken for a callback of that call: `"toString" in v` of what `Object.groupBy` makes is proven never `false`, and Node says `false`'
phase: P6
lane: front
status: claimed
owner: obj-O9
claimed_at: 2026-12-27T21:57Z
size: M
priority: critical-path
depends_on: [T-P6-423]
human_gate: null
touches:
  - "packages/front/src/no-prototype.ts"
  - "packages/front/test/fixtures/kept-functions/**"
  - "packages/front/test/kept-functions.test.ts"
  - "packages/translate/test/fixtures/kept-functions/**"
  - "packages/translate/test/kept-functions.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/tsir/test/kept-functions.test.ts"
  - "spec/README.md"
  - "spec/components/007-ownership-tier1.md"
kpis: [TSL-S2]
adrs: [ADR-EL-024]
evidence: []
ccr: CCR-EL-471
---

# T-P6-440 — A function that a built-in keeps

> **Filed 2026-12-27T21:57Z under PROTOCOL §16** by obj-O9, on the coordinator's order: a hole in T-P6-423, found by its author while writing T-P6-432.

## Goal
A function handed to a built-in counts as kept, and as called from anywhere, unless the catalogue says that the built-in runs it only during the call.

## Why
`packages/front/src/no-prototype.ts` takes every function handed to a built-in for a callback that only this call runs. A built-in can keep it, and somebody calls it later. On ad51f91a7 this is accepted, with no refusal and no assumption:

```ts
export const f = (xs: readonly number[]): boolean => {
  const fs: (() => Partial<Record<string, readonly number[]>>)[] = []
  fs.push(() => Object.groupBy(xs, () => "a"))
  const g = fs[0]
  if (g === undefined) return true
  const v: unknown = g()
  return typeof v === "object" && v !== null && "toString" in v
}
```

Node answers `false`, for `[]` and for `[1]`. Lean proves `∀ xs, f xs ≠ pure false` of the emitted code (axioms: `propext`). `Map.set`, `concat` and `Array.of` are accepted the same way.

## Read first
- `#library` in `packages/front/src/no-prototype.ts`; EL-COMP-007 §10, *An object without a prototype*
- `CallbackFlow` and `callbacksRunSynchronously` in `packages/tsir/src/builtins/catalogue.ts`: the second is `true` for a member nobody judged, so it cannot be the list

## Instructions
1. The catalogue has one mark for each member that runs the function at an argument place only during the call, and neither keeps it nor hands it on. Each is judged by its clause of ECMA-262. No mark: kept. The seed of a `reduce` and a `thisArg` are no such place.
2. A function at any other place is a function used as a value: any call that shows no body can be a call of it.
3. What a callback answers travels: the functions in the result of `map((x) => () => …)` are values too.
4. One row for each way to keep a function: `push`, `unshift`, `splice`, `fill`, `with`, `concat`, `Array.of`, `Array.from`, a list literal, a record literal, a spread, `Map` and `Set` (constructor, `set`, `add`), `Object.assign`, `Object.fromEntries`, `bind`, a closure, a default parameter, a class field, `Promise.then`, `Effect.succeed`, `Effect.sync`, `Effect.map`. A way that is refused for a reason of its own has a row that says so.
5. The same rule in T-P6-421 (an `in` in a kept function) and T-P6-432 (a read by key in one), on their branches.

## Acceptance criteria
- [ ] The rows are red before the change and pass after it
- [ ] The false statement above is proven in the real Lean of a program that keeps the old way out, and the program is refused
- [ ] A built-in that only calls its callback (`map`, `filter`, `some`) refuses nothing more than before
- [ ] `node scripts/record-tsir.mjs --check` → exit 0; the goldens and the corpus `--check` → exit 0
- [ ] Hand-applied mutants of each new branch, and each mark taken away, are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The entries of values from outside: T-P6-421, T-P6-432.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
