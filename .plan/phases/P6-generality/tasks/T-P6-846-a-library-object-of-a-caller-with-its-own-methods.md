---
id: T-P6-846
title: "A theorem about a `Map`, a `Date` or a class that a caller gives is proven, and Node runs a method of the caller's subclass"
phase: P6
lane: front
status: claimed
owner: obj-O6
claimed_at: 2027-01-01T23:10Z
size: M
priority: critical-path
depends_on: [T-P6-843]
human_gate: null
touches:
  - ".plan/mutation-scope.json"
  - "tests/import-layers.test.ts"
  - "tests/mutation-scope.test.ts"
  - docs/getting-started.md
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/library-object.ts"
  - "packages/front/src/ownership/made-by-program.ts"
  - "packages/front/src/ownership/realm.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/library-object-kind.test.ts"
  - "packages/front/test/fixtures/library-object-kind/**"
  - "packages/cli/src/assumption-families.ts"
  - "packages/cli/src/caller-inputs.ts"
  - "packages/cli/test/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/golden/tsir/**"
  - "fixtures/provenance/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/013-tsl-report.md"
  - "packages/front/src/caught-overflow.ts"
  - "packages/front/test/date-objects.test.ts"
  - "packages/front/test/string-or-date-union.test.ts"
  - "packages/front/test/ownership-realm.test.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/theorem-words.ts"
  - "features/step-definitions/ExtractSteps.ts"
  - "tests/fixtures/gate0/**"
  - "tests/gate0-rows.test.ts"
  - "spec/behaviors/004-tier1-ownership.md"
  - "spec/components/005-tsir-v0.md"
  - ".reports/tsl/**"
  - "spec/changes/**"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "packages/front/test/ownership-exact.test.ts"
  - "packages/front/test/ownership-integration.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-866
---

# T-P6-846 — A library object of a caller has a method of its own

> **Filed 2027-01-01** by obj-O1 on the order of the coordinator: finding G0-2 of the study of gate 0 (`gate0/theorems/t06-library-objects-from-a-caller` in `tsl-gate0-study`). An edge of T-P6-316.

## Goal
No theorem about a library object or an object of a class that is false in Node for a caller's subclass stays PROVEN without a located entry that excludes the object.

## Why
```ts
export const absent = (m: ReadonlyMap<string, number>, k: string): boolean => m.has(k) || m.get(k) === undefined   // PROVEN true for all m and k
export const steady = (d: Date): boolean => d.getTime() === d.getTime()                                              // PROVEN true for all d
```

TypeScript accepts these values without a cast, and Node gives `false` for each:

```ts
class Counts extends Map<string, number> { override get(k: string) { return super.get(k) ?? 0 } }
class Ticking extends Date { #n = 0; override getTime() { return this.#n++ } }
```

On the main branch no entry excludes them: `a:realm.1` holds, `c:callers` asks for the declared type only, and `Ticking` is what the text of `a:realm.7` asks for. T-P6-839 adds to `c:callers` that no list, `Map` or `Set` of a caller has a method of its own; that is not located, and it does not speak of a `Date` or a class.

## Decision (coordinator, 2027-01-01)
The form of T-P6-843: a located entry at every value of a library object type from outside on which a member is used or a question is asked. Its words say in substance: it is made by `Map` itself, so its prototype is `Map.prototype` and it has no own member of that name. The short and the located text of `a:realm.7` for a `Date` are made equal to it. For an interface (`ReadonlyMap`, `ReadonlySet`, `Iterable`, `PromiseLike`, `ArrayLike`) the words say which real object the model takes it for.

**Changed after the table (coordinator, 2027-01-01).** A `Map`, a `Set` and a `Date` get the located entry. A list does not: it would stand at 416 of 956 recorded theorems, and `c:callers` stands there already. `const d = new Date(n); d.getTime()` loses its `a:realm.7`, since the program makes the object. Conditions:
- The sentence on lists in `c:callers` is exact: the prototype is the `Array.prototype` of this program, and the list has no own member with the name of a built-in one, symbols included (`constructor`, which `map` and `slice` ask for the kind of the new list, and `Symbol.isConcatSpreadable`). It holds for lists inside records, lists, unions and dictionaries, and for what a handed-in function gives back. It no longer speaks of `Map` and `Set`. One test row for each line of the table holds the words against the value.
- The lines of the report and of the screen for a theorem on `xs.map(f).length === xs.length` are shown to the coordinator.
- drt never draws such values, and says so by the same entry.

**An `Effect` of a caller (coordinator's question of 2027-01-02).** The entry stood at a `yield*` only, for an own iterator. `Effect.succeed(1)` with an own `value` of 7 gives 7 by `yield*` and `Effect.catch`, and 1 by `Effect.map`, so `Effect.map(e, (n) => n)` equal to `e` was PROVEN and false in Node. The sentence says now that the library made the `Effect` and that it has no member of its own in place of one of the library, and the entry stands at each function of `Effect` that runs one from outside. Of `Option` and `Result` only fields are read; `Exit`, `Cause` and `Chunk` are refused.
- The types of Effect (Option, Either, Chunk, HashMap and so on) are looked at: a value from outside can be an object made by hand that type checks. So is a factory from a package.
- Nothing falls between this task and T-P6-843: dictionaries and records with a function field are named there or here.

**A value that holds itself (coordinator, 2027-01-01).** `last(l: Link)` walks `next` until `null`; "ends for every `l`" is PROVEN, and Node never returns for `ring.next = ring`, which has the declared type without a cast (`gate0/theorems/t15-a-value-that-holds-itself` in `tsl-gate0-study`). A type in Lean is a finite tree, so every theorem about such a value assumes that there is no ring, `last l = pure (f l)` as well. EL-COMP-007 §5a says it for the visited set only.
- A located entry, "holds itself nowhere: it is a finite tree", at every theorem whose argument from outside has a type that can reach itself: through lists, dictionaries, unions, other records, and what a handed-in function gives back.
- For an `unknown`, one exact sentence in `c:callers`.
- Count both before the code. Where the located entry stands at more than about 100 of the 956 recorded theorems, the coordinator is told, and the sentence holds for all.
- Show that each way in which a program could make a ring itself is refused: a field written later, a closure, a getter, a list put into itself.
- The same value held twice without a ring, `{ a: x, b: x }`, needs no entry as long as nothing asks `===` of objects. Say how `===` of two such fields is answered.

**Counted and decided (coordinator, 2027-01-01).** The located entry would stand at 283 of the 956 theorems. So there is no located entry: one exact sentence in `c:callers` holds for all values, `unknown` included. A reader must find their own case in it: "no value handed in contains itself, directly or through its fields, lists or dictionaries; a ring of linked objects, or a child that holds its parent, is not covered", and that a statement that a call ends depends on it. The short form on the screen names it too. `docs/getting-started.md` gets the same example, `last(l: Link)`.

**The rows of gate 0 (T-P6-857, 2027-01-01).** The study moves from `gate0/` to `tests/fixtures/gate0/`, so each path `gate0/…` in this file is there now. The rows of this task in `rows.mjs`: `t06` `absent_always`, `absentM_always`, `isListM_never`, `steady_epoch` (G0-2), and `t15` `last_ends` (G0-4). Each is red until the declaration is refused or the theorem names why. `TZ=UTC node scripts/low.mjs -- node --experimental-strip-types tests/fixtures/gate0/all.mjs --part t06,t15`, with Node 22.22.0. Where the entry says it in other words, `words` of the row is changed, and the reviewer reads the words against the value in `node.spec`. The `words` of the four `t06` rows are made narrower with this task (found by obj-O7): they accept `class that extends`, and since T-P6-839 `c:callers` says "an object of a class that extends `Array`", so a row can be green without this task. They ask for the words of the entry of this task about `Map`, `Set` and `Date`, and each row is shown to be red without the fix.

## Instructions
1. Make the table first and send it to the coordinator before the code. One line for each of `Map`, `Set`, `ReadonlyMap`, `ReadonlySet`, `WeakMap`, `Date`, `Error` and its subclasses, `RegExp`, `Promise`, the typed arrays, a list and a `ReadonlyArray` (a class that extends `Array`; an own `map` or `Symbol.iterator`), `URL`, and whatever else has a model. Each with Node beside it, and which entry excludes the value today.
2. Classes of the program in the same table: `class A { f() { return 1 } }` and `g(a: A) = a.f()` with a caller's `class B extends A` that has another `f`; a getter in the place of a field; a field to which a `Proxy` gives a changing value.
3. Inside the program `TSL-E205` refuses the subclass. Show in a test that no other flow gets through: a class expression, `Object.setPrototypeOf`, a factory from a package.
4. No entry where the program makes the value.
5. Settle with the sentence of T-P6-839 in `c:callers` what each of the two says, so that no value is excluded by words in one place and allowed in the other.
6. Count the recorded theorems, the accepted declarations of qadi and those of the outside projects that get the entry.

## Acceptance criteria
- [ ] Both theorems above carry the entry, in rows that run Node → exit 0
- [ ] The table stands in a test
- [ ] `node scripts/record-tsir.mjs --check`: unchanged, or each difference with its reason
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The kind of a value, such as `Array.isArray(m)` of a `ReadonlyMap`: T-P6-843. A hidden `then`: T-P6-844, which comes after this task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T23:10Z · obj-O6 · claim
- By the coordinator's word this begins on the branch of T-P6-843 (b81bef331), before that has landed. T-P6-843 lands first, then this, then T-P6-844 (a868d9042a7000864).
- CCR-EL-846 was taken by T-P6-816, so this task has CCR-EL-866.
