---
id: T-P6-430
title: 'A thrown `Record<string, V>` is a `Map` in Lean: `throw { a: 1 }` and `throw new Map([["a", 1]])` are proved to throw the same value'
phase: P6
lane: translate
status: done
owner: obj-O1
claimed_at: 2026-12-27T21:21Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "lean/TsLean/Oracle.lean"
  - "packages/translate/src/codec.ts"
  - "packages/translate/test/thrown-dictionary.test.ts"
  - "packages/translate/test/fixtures/thrown-dictionary/**"
  - "packages/cli/test/drt-thrown-dictionary.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/value-cases.ts"
  - "packages/tsir/test/value.golden.json"
  - "lean/TsLean/Value.lean"
  - "lean/TsLean/Tests/Value.lean"
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - "fixtures/README.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-467
---

# T-P6-430 — A thrown dictionary is written as a `Map`

> **Filed 2026-12-27T21:03Z under PROTOCOL §16** by obj-O1, from a line under O1 ("Found on the way", program `mp` of the reviewer of T-P6-305). Silent: an edge of T-P6-316.

## Goal
A value thrown under the opaque carrier says whether it is a plain object or a `Map`.

## Why
```ts
export function dict(n: number): number { const r: Record<string, number> = { a: 1 }; if (n > 0) throw r; return 0 }
export function map(n: number): number { const r = new Map<string, number>([["a", 1]]); if (n > 0) throw r; return 0 }
```
Both are accepted. Proved on the emitted text, on beeb03bc8 (axioms: `propext` only):
```lean
theorem same : dict (.int 1) = map (.int 1) := by rfl
theorem dictThrowsMap : (dict (.int 1)).run =
  some (.error (.thrown (.mapV [(.str (TsLean.JsString.ofUtf16 "a"), .int 1)]))) := by rfl
```
In Node `dict(1)` throws the plain object `{ a: 1 }`, and `e instanceof Map` is `false`. Under the opaque carrier no type says which of the two it is. EL-COMP-009 §7.3 says that the encoding is the value, so that two different values are two thrown values, and `ValueCodec.encodeUntyped` writes a plain object as `{rec}` and a `Map` as `{map}`. Lean writes both by `Oracle.encMap`.

The other way round: `throw [{ a: 1 }]` of a `Record<string, number>[]` and of a `{ a: number }[]` throw the same data in Node, and are two values in Lean (`mapV` and `recV`).

The differential test reports the difference (27 of 60 cases of program `mp`), so the gate is not wrong. A program of its own cannot see it today: a caught value may only be thrown again (TSL-E101), and two thrown types in one function are refused (TSL-E240).

## Read first
- `packages/translate/src/codec.ts`: the encoder of the form `map`, and the mode `structural`
- `lean/TsLean/Oracle.lean`: `encMap`
- `packages/tsir/src/value.ts`: `encodeUntyped`; spec 009 §7.3 and §7.4

## Instructions
1. Red first: the two theorems above in real Lean, and the program in the differential test.
2. The structural encoder writes a `map` marked `plain` as a record of its own entries, in the order of [[OwnPropertyKeys]], at every depth (in a list, a tuple, a field, an option, a union, a `Map`). The typed encoder keeps `{map}`: there the type says which one it is.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/thrown-dictionary.test.ts packages/cli/test/drt-thrown-dictionary.test.ts` → exit 0, red before
- [x] `dict (.int 1) ≠ map (.int 1)` is proved, and no case of the differential test diverges on either
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The names of `recV` are Lean `String`s, which cannot hold a lone surrogate; a key of a dictionary can. `unitsToString` would make another name of it, which is false again.
- Does a reader of thrown values (the DRT comparator, `analyze`) take the `{map}` of a dictionary today? Look before you change it.

## Out of scope
- Two fractions are one thrown value (`frac`), and the order of the keys of a declared record: EL-COMP-009 §7.4 and ADR-EL-008 state them.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T21:21Z · obj-O1 · claim, with a plan amendment (PROTOCOL §6.3)
- A key of a dictionary may hold a lone surrogate, which no Lean `String` holds, so the value needs a form for it: `touches` takes `Value.lean` and `value.ts` with their golden cases. The differential test is in `packages/cli/test`, where the others that build an oracle are.
- Four files are shared with claimed tasks: `codec.ts` and `value.ts` with T-P6-382 and T-P6-412, `Oracle.lean` with T-P6-412, `Value.lean` with T-P6-419. Each change here is a few lines in other places of them; who lands second rebases.

### 2026-12-27T21:55Z · obj-O1 · claimed → review (CCR-EL-467)
- **Base**: main `c5717d7a1`. The task stands alone there.
- **The rule**: a value thrown under the opaque carrier is written as what it is in Node. The structural encoder (`packages/translate/src/codec.ts`) writes a `map` marked `plain` by the new `TsLean.Oracle.encDict`, `{rec}` of its own entries in their order, at every depth; a record with one in a field gets a structural encoder (`holdsPlain`). A `Map` stays `{map}`, and so do both at their type (typed encoder, decoder).
- **A name with a lone surrogate**: no Lean `String` holds one, so such an object is the new `TslValue.dictV`, and its name is `{utf16}` in the `{rec}` row, in both readers and writers. `TslValue.ofOwnEntries` alone makes one and only then, so one value has one term.
- **Before**: `dict (.int 1) = map (.int 1)` by `rfl`. **After**: `throwsDict 3 ≠ throwsMap 3` and four more pairs are proved in the test, and `throwsDictList 3 = throwsRecordList 3` (`[{ a: 1 }]` of a dictionary and of a declared record, one value in Node) holds by `rfl`.
- **The class: every place where a `Record<string, V>` and a `Map` share a Lean value** (probed on main)

  | Place | Outcome |
  |---|---|
  | thrown under the opaque carrier: alone, `async`, in a list, tuple, option, field, union, dictionary, `Map` | was false, right now |
  | `catch` | the caught value may only be thrown again (`TSL-E101`) |
  | a value or field typed `unknown` | a `Map` is refused (`TSL-E512`); a dictionary is `Unknown.obj` |
  | a union with a `Map` or a dictionary as a member | refused (`TSL-E103`, `TSL-E117`) |
  | Effect's failure channel | keeps its type; `die`, `orDie` and a throw in `Effect.sync` are refused (`TSL-E401`, `TSL-E500`) |
  | `typeof` | the same in Node |
  | `in` | refused (`TSL-E201`) |
  | `JSON.stringify`, `Object.keys` and `values` of a `Map` | refused (`TSL-E305`, `TSL-E214`) |
  | `String`, a template, `join`, `isFrozen` | refused (`TSL-E219`, `TSL-E214`) |
  | an external given one or the other | two externals: the type is in the name |

- **Evidence**: `npx vitest run packages/translate/test/thrown-dictionary.test.ts packages/cli/test/drt-thrown-dictionary.test.ts` → 3 passed: 25 throwing functions equal to Node's capture, 0 divergences in 60 cases of each of 28 functions. With the old encoder 2 failed. With the 20 other test files on codecs, throws and the oracle, and `spec-gate`: 284 passed. `pnpm typecheck:packages` → 0. `node scripts/gen-corpus-lean.mjs --check` → 158 files identical.
- **`compare-outputs --base c5717d7a1 --package translate`**: 11 of 642 programs changed, and 1 new. No program lost: over the recorded programs each has the same number of emitted and refused declarations with the same codes. The text gains `encS_` encoders of records with a dictionary, two encoders of variants write one, and `leanLine` moves.
- **Mutants by hand**: 18. 16 were killed by the tests or by the `#guard`s of the golden cases. "The typed encoder writes `{rec}` too" survived, so three functions that return or take one at its type are in the differential test, and it is killed. The case `typeofUnion` of `holdsPlain` survived because no member of one can hold a dictionary: it is taken out.
- **For the rebase of T-P6-412 and T-P6-382**: `codec.ts` has one new function, one condition in the fixpoint of `structural` and one in the case `map` (with T-P6-382 that case calls `inner`); `value.ts` has `plain` on the form `map`. T-P6-412 writes a plain object in an `unknown` as `{map}` and refuses a thrown one that holds an `unknown`, so the two rules do not meet.
- `pnpm check` is deferred (§9.2).

### 2026-12-27 · obj-O1 · after the review of obj-O1-rev-430
- `rowName` in `Value.lean` took every value that decodes to a string (a `{shared}` with root `"a"`), and `fromJson` only `{utf16}`. Lean now asks for `utf16` too. The document is in `REJECTS`; its `#guard` fails with the old `rowName`.
- EL-COMP-009 §7.4 says what the gate does not see of a thrown dictionary: the order of its keys, and an entry that is `undefined` in Node and missing in Lean. The exact JSON guards see both; `throwsUndefinedEntry` is new there.
- `npx vitest run packages/tsir/test/value.test.ts packages/tsir/test/value.property.test.ts packages/translate/test/thrown-dictionary.test.ts packages/cli/test/drt-thrown-dictionary.test.ts` → 28 passed; `lake build TsLean` → 0 errors.

### 2026-12-27T22:30Z · obj-O1-rev-430 · review → done
- **Reproduced on main** (`c5717d7a1`), on the emitted text, axioms `propext` only: `dict (.int 1) = map (.int 1)` and, for `{}` and an empty `Map`, `dict0 (.int 1) = map0 (.int 1)`, both by `rfl`.
- **Attacked** with four programs of my own (about 90 throwing functions, each at 1, 2 and 3; Node's `encodeUntyped` against the Lean value, and every pair of equal terms against Node): empty objects, integer-like, `__proto__`, `constructor`, `""` and sentinel keys, duplicates, `NaN`, infinities, `undefined`, lone surrogates alone, inside and around another object, lists, tuples, options, `Map`s, variants, generic records, classes, constants, `async`, rethrow by a call. What still differs from Node is stated in EL-COMP-009 §7.4 and is older than this task: `-0` is `0`, two fractions are one, a declared record is in declaration order, an optional `undefined` is absent.
- **Findings, both closed in f0447b98b**: the Lean reader took a `{rec}` name that `fromJson` refuses; the gate does not see the order of the keys of a thrown dictionary, nor a lost `undefined` entry (§7.4 says so now).
- **An open hole: the rule is not complete until T-P6-442.** `thr<T>(x: T) { throw x }` called with a `Map` first and a dictionary second still throws one Lean value for both, a `Map`: `encodeTypeInstance` (`packages/front/src/mono.ts`) gives `Record<string, V>` and `Map<string, V>` one instance. The same cause makes `"a" in un(new Map([["a", 1]]))` true in Lean and false in Node. It is on main without this task and is the front end's; T-P6-442 closes it.
- **At its type** a dictionary and a `Map` stay one Lean type (`JsMap`): two functions that return one of each can be stated equal, and the TypeScript type says which is meant.
- **Mutants of the reviewer** (`codec.ts`, `thrown-dictionary.test.ts`): the case `list` of `holdsPlain` is `false`; a `Map` of dictionaries is not looked into; every map is written by `encDict`: all 3 killed. 19 `{rec}` documents with odd names read alike by `fromJson` and by Lean.
- **Added by the reviewer**: the two new test files are in `SPAWNING_TESTS` (`vitest.config.ts`); the gate was red on it (`tests/vitest-projects.test.ts`).

### 2026-12-27T23:15Z · obj-O9-rev-411 · landing, one gate with T-P6-411, 414, 417, 418 and the split of T-P6-409
- **Numbers**: `spec/README.md` 1.451 and EL-COMP-009 1.45, since 1.44 is T-P6-411. The code is that of the review.
- **Corpus report**: one line moves, `kernel replay of` 2876 → 2877 declarations. The new one is `TsLean.TslValue.dictV`, on which each theorem about a `TslValue` rests. The golden follows in a commit of its own.
- **`outcomes`, step 71, two runs on b083d39d6**: the first was red. Its first replay lost `EvaluationId.ts`, its second `Matcher.ts`, both `extraction-failed`; the counts were short by those of `Matcher.ts` alone (986 → 914 declarations, 98 → 76 extracted). The second run was green, 98 of 986 as committed: its first replay lost `PortAccess.ts`, its second none. Another module each time and no other count: it is the known fault of `scripts/tsl-census.mjs`, which takes a worker for failed when TypeScript writes `context canceled` at the end of a good run (repair with obj-O1-rev-430), and not this task.
