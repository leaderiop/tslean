---
date: 2027-01-02
task: T-P6-846
---

CCR-EL-866 — T-P6-846, a library object of a caller, and a value that contains itself (TSL-S2; EL-COMP-007 §10, EL-COMP-013 §4). `m.has(k) || m.get(k) === undefined` was proven `true` for every `m: ReadonlyMap<string, number>`, and Node gives `false` for an object of `class Counts extends Map` whose `get` gives `0`, which TypeScript takes without a cast. `d.getTime() === d.getTime()` was the same for a class that extends `Date`, and that class met the words of the seventh realm assumption: it asked for a slot and a prototype chain. The assumption now says who made the object: the `Date`, `Map` or `Set` of this realm, not a class that extends it and not a hand, and that it has no own member with the name of a built-in one or with a well-known symbol as its key. It has a located entry `a:realm.7.<name>.<n>` at each place that asks a `Date`, a `Map` or a `Set` which the program did not make: a member, the coercion of a `Date`, an iteration, a built-in that gets one, `instanceof`. A `Date` that the program makes has none any more, also where it is in a local, and `new Date(d)`, of which §10 said that it relies on nothing, has one: an object made by hand gives its own `valueOf`. An `Effect` of a caller can have a member of its own too: with an own `value`, `Effect.succeed(1)` gives 7 by `yield*` and by `Effect.catch`, and 1 by `Effect.map`, so `Effect.map(e, (n) => n)` was proven equal to `e`. A `yield*` and a function of `Effect` that run one which the program did not make have the entry as well. `c:callers` no longer speaks of `Map` and `Set`; its sentence on lists names the prototype, `constructor` and the well-known symbols. It says for every value that it does not contain itself: a type of the model is a finite tree, and "`last(l)` ends" was proven for `ring.next = ring`. Of an `unknown` it assumes the same. The comparison with Node hands in none of these values.

## spec/behaviors/004-tier1-ownership.md

CCR-EL-866 — T-P6-846: BEH-EL-015 and BEH-EL-016, the seventh realm assumption and its entry.

## spec/behaviors/007-p5-library-adapters.md

CCR-EL-866 — T-P6-846: BEH-EL-025, `packages/front/src/ownership/realm.ts` holds the assumption on an `Effect` that the program did not make.

## spec/components/005-tsir-v0.md

CCR-EL-866 — T-P6-846: §6, `instanceof` of a value that the program makes has no entry.

## spec/components/007-ownership-tier1.md

CCR-EL-866 — T-P6-846: §10, the seventh assumption: its words, the places that ask, and what the program makes.

## spec/components/009-drt-encoding.md

CCR-EL-866 — T-P6-846: §8.7, library objects are ordinary ones.

## spec/components/013-tsl-report.md

CCR-EL-866 — T-P6-846: §4, *The caller*: an ordinary list, and a value that contains itself.

## spec/invariants.md

CCR-EL-866 — T-P6-846: INV-EL-021 names the same file in its closed list.
