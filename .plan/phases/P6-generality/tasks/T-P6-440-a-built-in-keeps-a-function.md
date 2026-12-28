---
id: T-P6-440
title: 'A function that a built-in keeps (`fs.push(f)`, `m.set("a", f)`) is taken for a callback of that call: `"toString" in v` of what `Object.groupBy` makes is proven never `false`, and Node says `false`'
phase: P6
lane: front
status: done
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
  - "vitest.config.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-024]
evidence: ["commit da7478ede", "commit 71a9f363b", "commit 5d998f029"]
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
- [x] The rows are red before the change and pass after it
- [x] The false statement above is proven in the real Lean of a program that keeps the old way out, and the program is refused
- [x] A built-in that only calls its callback (`map`, `filter`, `some`) refuses nothing more than before
- [x] `node scripts/record-tsir.mjs --check` → exit 0; the goldens and the corpus `--check` → exit 0
- [x] Hand-applied mutants of each new branch, and each mark taken away, are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The entries of values from outside: T-P6-421, T-P6-432.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T22:30Z · obj-O9 · in-progress → in-progress (ready for review)
- Did: the catalogue has a fact `onlyCalls`, the argument places whose function a member only calls and neither keeps nor hands on; none by default. In `no-prototype.ts` a function at any other place of a built-in is one used as a value. Marked, each read in ECMA-262: of lists `every filter find findIndex findLast findLastIndex flatMap forEach map reduce reduceRight some sort toSorted` (place 0; typed arrays the same but `flatMap`), `Array.from` and `TypedArray.from` (1), `forEach` of a Map and a Set (0), `Object.groupBy` and `Map.groupBy` (1), `replace` and `replaceAll` (1).
- Acceptance: branch `tsl/T-P6-440`, head 06b0f7180. 180 tests of the five files pass; `node scripts/record-tsir.mjs --check` exit 0, 428 recordings; goldens 53 and corpus 158 byte-identical; 85 related test files, 6,726 passed and 1 failed (Flakes).
- Red before: on main's code push, unshift, splice, Map.set, Set.add, with, concat, toSpliced, Array.of, the seed of a reduce, and a read back through pop, shift, slice, toReversed and for-of were accepted. Each row is a program of its own.
- Lean: `packages/translate/test/kept-functions.test.ts` proves `asked xs ≠ pure false` for every list, axioms [propext], of the program with `push` as main emitted it; Node answers `false`.
- Tree: 5d4d1d959c140e65dadc9f59ff84926332aaa1eb; base e8cde4a99
- Baseline-only: no
- Probes: 32 mutants by hand (each branch, each mark taken away), all killed; one survived first and got two rows (`inFrom`, `inMapBeside`).
- Regenerated artifacts: the catalogue golden (one new fact per row, nothing else); claims-part unchanged
- Flakes: `packages/cli/test/analyze.test.ts`, "analyzes a project and writes a schema-valid report" failed in the related run, reason not kept; alone it passed, and "respects the depth flag" timed out at 30 s, load 110 to 215. NOT seen green in one run: rerun the file on a quiet machine.
- Evidence: the commits a44764568 and 06b0f7180. In the generality projects and qadi the counts of extracted and refused declarations are those of main.
- Deviations: the function of `JSON.parse`, `JSON.stringify` and `getOrInsertComputed` has no mark: it counts as kept, which refuses more and is safe.
- Open: none
- Next: `tsl/T-P6-421-on-440` carries the same rule for the entries.

### 2026-12-27T22:55Z · obj-O7-rev-421 · review → done, approved; for a joint gate
- **Hole reproduced on main ad51f91a7, independently**: `push` and `Map.set` of `() => Object.groupBy([n], all)`, read back and called, give `true` in the emitted Lean with `groupBy` defined as Node answers it, and `false` in Node.
- **My programs**, each extracted alone: 12 ways accepted on main where Node says `false` (`push` of a literal and of a named function, `unshift`, `splice`, `concat(f)`, `Array.of`, `Map.set`, the seed of a `reduce`, a read back through `pop`, `shift`, `slice`, `toReversed`) are refused `TSL-E214`. No other of about 270 programs is newly accepted, and the ones with a callback that is only called stay accepted.
- **The list**: each mark read again in ECMA-262. `replace` hands its replacer to the `Symbol.replace` of the searcher, which could keep it; a searcher written in the program is refused by itself (`TSL-E214`).
- **Mutants by hand**: 11, all killed.
- **Outputs**: `compare-outputs.mjs --base main` → 0 of 645 programs changed, 3 new, 0 gone.
- **Added by the review**: `packages/translate/test/kept-functions.test.ts` in `SPAWNING_TESTS`; the first gate was red without it.
- **Rebase**: the numbers of the revisions only (`spec/README.md` 1.453, EL-COMP-007 1.57), after T-P6-425.
- **Gate**: stopped at 4cf9e7691 on the coordinator's order, so that a joint gate runs once. Green there: documents, plan-state, source-rows, source-readers, static-steps, guards, lean-build, emission, drt-pr, lean-scenarios, report-claims, outcomes. **Not run by the review**: spec-readers, recorded-tsir, digest, cli-pins, the suites of front, translate and tsir, front-stress. The joint gate owes them.
- **`packages/cli/test/analyze.test.ts`**: not run by the review (stopped in the queue). The author reports it green later, in the related run of T-P6-421, which holds this code. `pnpm check` is deferred to the sentinel (§9.2).
