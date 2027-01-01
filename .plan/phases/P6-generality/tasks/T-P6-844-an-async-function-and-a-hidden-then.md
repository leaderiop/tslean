---
id: T-P6-844
title: "An async function that gives back an object is proven to give that object, and Node takes what its hidden `then` gives"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: critical-path
depends_on: [T-P6-843]
human_gate: null
touches:
  - "packages/front/src/ownership/**"
  - "packages/front/src/extract.ts"
  - "packages/front/test/thenable.test.ts"
  - "packages/front/test/fixtures/thenable/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/golden/tsir/**"
  - "fixtures/provenance/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/**"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-844 — An async function gives back an object with a hidden `then`

> **Filed 2027-01-01** by obj-O1 on the order of the coordinator: a false theorem on main, found while the table of T-P6-843 was made. An edge of T-P6-316.

## Goal
No theorem about an `async` function that is false in Node for an object with a `then` stays PROVEN without a located entry that excludes the object.

## Why
```ts
interface HasId { readonly id: number }
export async function same(o: HasId): Promise<HasId> { return o }   // PROVEN: gives o
```

TypeScript accepts this call without a cast, and Node gives `5`:

```ts
await same(Object.assign({ then: (k: (n: number) => void) => k(5) }, { id: 1 }))
```

A promise that is resolved with an object asks it for `then`, its own or an inherited one, and calls it. The type `HasId` does not show one. No entry excludes the object.

## Decision (coordinator, 2027-01-01)
The same kind of entry as in T-P6-843: "has no `then`, of its own or inherited", located at each `return` and each `await` of an `async` function whose type does not show one.

**The same inside a program (coordinator, 2027-01-01).** `gate0/theorems/t32-a-value-with-a-member-then` in `tsl-gate0-study` (2eae998c4) needs no caller: `const wide = { n: 1, then: (give) => { give({ n: 2 }) } }` is handed to an async function as `N`; `inside() = 1` is PROVEN, Node gives 2. So the task has two halves.
1. Inside a program the member is in sight. Where a value whose real members contain `then`, or may contain it, is narrowed to a type without it and can reach the result of an async function, `await`, `Promise.resolve` or what `then` gives back, it is refused, with the place where the member was lost. First the simplest rule that is exact: whether any accepted object in the program has a member `then` at all that can be called. If none has, only values from outside remain. The finer rule only where the count in the corpus, qadi and the outside projects shows that the simple one refuses real programs.
2. From outside: a located entry at the theorem, "has no member `then` that can be called", for object types in such a place. A `then` that never calls back also makes the call never end: the words cover that too. A number, a text and the like need none; lists, `Map`, `Date` and the values of Effect need it as well.
Rows: both functions of t32, `return await`, an async arrow, `for await` if it is accepted, a promise inside a list. Order: T-P6-843, T-P6-846, then this.

**Which places (measured by the study, 2027-01-01; `gate0/programsT/t03-then-passed-on.ts`, 118f18d0a).** The place is the object itself as the result of an async function and as the operand of `await`, not every object that lives on over an `await`. Twelve rows:
- Node differs when an async function gives back the object itself: with a plain `await`, in `try`/`catch`, in `try`/`finally`, as an element of `Promise.all`, in a loop, with the type `N | undefined`, through two functions.
- Node agrees: the field copied out first, the object inside a list, or in a field of another object, held over an `await` and not given back, and a `then` that is no function.

**The rows of gate 0 (T-P6-857, 2027-01-01).** The study moves from `gate0/` to `tests/fixtures/gate0/`, so each path `gate0/…` in this file is there now. The rows of this task in `rows.mjs`: `t32` `inside_1`, `from_caller` (G0-7), and the set `programsT`; `inside_1` is green too when the comparison gives Node's value. Each is red until the declaration is refused or the theorem names why. `TZ=UTC node scripts/low.mjs -- node --experimental-strip-types tests/fixtures/gate0/all.mjs --part t32,programsT`, with Node 22.22.0. Where the entry says it in other words, `words` of the row is changed, and the reviewer reads the words against the value in `node.spec`.

## Instructions
1. Make the table first: `return`, `await`, what an arrow gives back, `Promise.resolve`, `Promise.all`, `then` with a callback that gives an object, `Effect.promise`, for a record, a class, a union with a tag, a dictionary, a list, a tuple, a `Map`, a function, an option of each, and `unknown`. Each with Node beside it. What else is PROVEN and false goes to the coordinator before the code.
2. What the program builds itself: an object whose `then` the type has lost by widening may not get to such a place, or is refused.
3. No entry where the value is known to be made in the program, nor for a primitive.
4. Count how many recorded theorems and accepted declarations of qadi get the entry.

## Acceptance criteria
- [ ] The theorem above carries the entry, in a row that runs Node → exit 0
- [ ] The table stands in a test
- [ ] `node scripts/record-tsir.mjs --check`: unchanged, or each difference with its reason
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The kind of a value: T-P6-843.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
