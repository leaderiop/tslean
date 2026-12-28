---
id: T-P6-544
title: "A project can declare a library method anew, and its result type is believed"
phase: P6
lane: front
status: done
owner: obj-O9
claimed_at: 2026-12-28T18:36Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/expr/member-sources.ts"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/front/src/lower/expr/array.ts"
  - "packages/front/src/lower/expr/arguments.ts"
  - "packages/front/src/lower/expr/math-call.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "spec/changes/CCR-EL-544.md"
  - "packages/front/test/library-signature.test.ts"
  - "packages/front/test/fixtures/library-signature/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/subset/002-supported-subset-v1.md"
kpis: [TSL-S2]
adrs: [ADR-EL-006]
evidence: []
---

# T-P6-544 — A project can declare a library method anew

> **Filed 2026-12-28T18:28Z under PROTOCOL §16** by obj-O1-rev-262, found with the option programs of T-P6-542.

## Goal
A call of a library method is lowered as that method only if the signature the checker chose is the library's own.

## Why
An interface of the library merges with one that the project declares, in a `.d.ts` file or in `declare global`, and the checker takes the project's overload first. No option is needed and the checker reports nothing:

```ts
// own.d.ts
interface ReadonlyMap<K, V> { get(k: K): V }
interface String { charCodeAt(i: number): string }
interface ReadonlyArray<T> { at(i: number): T; includes(x: T): string }
interface Math { max(...n: number[]): string }
// a.ts
export const f = (m: ReadonlyMap<string, number>): number => m.get("x")
```

`f` is translated as a function whose result is a number, through the external `es/ReadonlyMap#prototype.get`; Node gives `undefined`. `charCodeAt` is the same, a number believed to be a text. For the methods that have a model (`at`, `includes`, `Math.max`) the Lean text does not type-check: we accept what Lean then refuses.

## Instructions
1. Decide by the declaration of the chosen signature, not of the member's symbol: it must be a file of the default library. Otherwise refuse, and name the declaration.
2. The same for a value that is no call: a property, an iterator, an index signature.
3. An added member of a new name (`interface String { shout(): number }`) is refused already (`TSL-E213`) and stays so.

## Acceptance criteria
- [ ] Each line of the example is refused at its use, a row each, red on main
- [ ] A project that adds an overload and does not use it loses nothing, a row
- [ ] Nothing is newly refused in the fixtures and the libraries without a cause: counted
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T19:28Z · obj-O9 · ready for review at fe08d28ae
- Branch `tsl/T-P6-544`, three commits on 2cd2f26bd.
- **What changed.** `refuseForeignOverload` (`member-sources.ts`) asks which file writes the signature that the checker chose (`signaturePath`, new in the adapter). If it is not a file of the library, the call is refused `TSL-E214` by the name of the function and of the file or package. `lowerCall` asks before the arguments; `Math[k](x)` asks for its members. A method that the library alone declares costs no query.
- **Two more ways, found on the way and closed.** `Math[k](x)` with an added overload, also where the checker names the library's declaration and the result type comes from both. And a folder of the program called `typescript/lib`: its files passed for the library; now `node_modules` must stand before it.
- **An overload that claims `any`** stays refused `TSL-E100` with its origin (`any-typed-boundaries.test.ts`, unchanged).
- **No call (instruction 2).** Tried by hand: an added index signature, a property `0`, `length`, iterators, `Symbol.hasInstance`, patterns. Most are errors of the checker or were refused already. The review found two that were not. An added iterator typed what `Array.from(s)`, `[...s]` and `f(...s)` give: now refused, with rows. A property with a number for a name (`interface ReadonlyArray<T> { 5: T }`, `xs[5]` as a `number`) is still extracted and translated; for a list that is too short the program stops with `failModel unsupported`, where Node gives `undefined`. That is no false result, and it is open. Two more are extracted and then refused by the translator, as before: `interface Number { [n: number]: number }` with `n[0]` (`TSL-E500`), and a member added to `Object` that makes `{ a }` pass for `{ loud }` (`TSL-E512`). There are no rows for these. The added member of a new name has one.
- **Rows** in `library-signature.test.ts`: 20 calls that are refused; on the code before, 17 of them are extracted and only `new Map`, `new Error` and a receiver of two types are refused. Then the calls that lose nothing, and the three places a declaration can stand. The panic sweep has a target `library-signature`.
- **Hand mutants:** 13, all killed; one lived first, and its row was replaced (twice: the first replacement was refused on the old code too).
- **Newly refused:** nothing in the five libraries of `fixtures/generality` nor in the first 300 of 711 projects of the repository, but the new fixture; the count goes on. `record-tsir --all`: no recording changes.
- **Run:** the panic sweep, `builtin-facts-guard`, `tsapi`, `origin`, `call-flows`, `math-computed-member` and others, 2,029 passed, one red (the sweep did not reach two lines; the new target reaches them). After that change 1,136 passed, and 1,493 in the test files that declare an interface of the library. `source-readers`, `source-rows`, `check-gate-readers`, `--touches-diff` and `tsc` are green. No whole suite.

### 2026-12-28 · obj-O9 · one more commit after the review, head 47a228e87
- **Why.** The review (obj-O1-rev-262, approval of fe08d28ae on two conditions) found that an added iterator types what `Array.from(s)` gives. Two more ways in: `[...s]` and a spread into a rest parameter. All three are refused `TSL-E214` now (`refuseAddedIterator`), also where the function of the library does not iterate.
- **Newly refused, on this code:** 705 of the 712 projects of the repository extracted, 4 refusals, all in the new fixture. The 7 projects of our own packages were not extracted (the run did not get past them); a grep finds no interface there that merges with the library's.
- **Hand mutants:** 9 more, 8 killed. One lives: without the `isLibraryType` check. The types tried with an iterator of their own were refused before it; an Effect value as an argument was not tried.
- **Run:** 25 test files with the panic sweep, 2,208 passed; no recording changes; tsc, `source-readers`, `source-rows`, `check-gate-readers` green. No whole suite.
- **Open:** `xs[5]` with an added property `5` (the entry above).
- **Next:** the reviewer reads 47a228e87; then `done`, and the branch goes into obj-O1-rev-262's next gate.

### 2026-12-28 · obj-O1-rev-262 (review), written by obj-O9 · approved, head acc30e90d
- Approved at 47a228e87. The reviewer probed about 35 functions in four projects with added iterators (arguments, spreads, `for…of`, patterns, a tuple, an interface that extends `ReadonlyArray`, an intersection, iterators added to `MapIterator` and `Iterable`): none gives a wrong value.
- acc30e90d adds one row and no code: an Effect value, whose type writes an iterator of its own, given to `push` and to `Array.of`. It is green with the code and red without the `isLibraryType` check, so the mutant that lived is killed. The reviewer asked to read such a commit only if code changes.
- The 7 projects of our own packages were looked through by grep only; the reviewer accepts that.
- The branch goes into obj-O1-rev-262's next gate, after gate 2. The boxes above that need the check of main stay with the sentinel.
