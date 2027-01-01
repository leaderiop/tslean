---
id: T-P6-355
title: "`const o = { length: n }; Array.from(o, f)` is refused, though the object has no index: `Array.from` does not judge the object it reads as exact"
phase: P6
lane: front
status: done
owner: obj-O7-rev-421
claimed_at: 2027-01-01T00:27Z
size: S
priority: normal
depends_on: [T-P6-293, T-P6-297]
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/tsir/src/builtins/external-operands.ts"
  - "packages/front/test/array-like-by-name.test.ts"
  - "packages/front/test/fixtures/array-like-by-name/**"
  - "packages/front/test/external-lossy-arguments.test.ts"
  - "packages/translate/test/array-like-by-name.test.ts"
  - "packages/translate/test/fixtures/array-like-by-name/**"
  - "packages/tsir/test/external-operands.test.ts"
  - "spec/README.md"
  - "packages/translate/test/external-lossy-arguments.test.ts"
  - "packages/front/test/fixtures/external-lossy-arguments/input.ts"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/container-of-a-claimed-record.test.ts"
  - "fixtures/provenance/packages_front_test_fixtures_array-like-by-name_tsconfig.json_input.ts.md"
  - "fixtures/provenance/packages_translate_test_fixtures_array-like-by-name_tsconfig.json_input.ts.md"
  - "vitest.config.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/changes/CCR-EL-805.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/013-tsl-report.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-805
---

# T-P6-355 — an object `Array.from` reads by index, through a name

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf191-impl-T-P6-293, from its probes. Loud (`TSL-E214`), never a wrong value.

## Goal
`Array.from(o, f)` where the program shows that `o` has only the keys of its type is accepted as the same object written at the call is.

## Why
```ts
export const viaName = (n: number): number[] => { const o = { length: n }; return Array.from(o, () => 0) }
```

`Array.from` reads each index below the `length`, and an index the type does not declare may be there: `const o: { length: number } = xs`. So T-P6-293 accepts an object written at the call, and refuses any other. The front end already knows which records are exact (spec 007 §6, R-Exact), but it asks for exactness only at the operand of a member with a `reflects` fact. `Array.from` has none: with one, an array, a set, a map or a tuple given to it is refused `TSL-E305`, since the fact holds for every type of the operand.

## Read first
- `packages/tsir/src/builtins/catalogue.ts`: `REFLECTS`
- `packages/front/src/ownership/exact.ts`: the reader of `reflects`
- `packages/tsir/src/builtins/external-operands.ts`: the use `iterate` of a record

## Instructions
1. Red first: `viaName`; an object with indexes through a name; a parameter with `//@ exact o`; an array given at `{ length: number }` (refused); an array, a set, a map, a string and a tuple (accepted as before).
2. The operand of `Array.from` must be exact only when it is a record read by index (`arrayLikeOf`). An exact one is judged as the object written at the call: the keys of its type, with an optional index as `undefined` or its value.
3. The rows `viaName` and `viaParameter` of `external-lossy-arguments` follow.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/array-like-by-name.test.ts packages/translate/test/array-like-by-name.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for a whole length, a fraction and a given index
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T01:30Z · obj-O7-rev-421 · claimed → review (head 678dcf494, on 228fca16a: T-P6-356 and T-P6-792 are below it)
- **Did:** `Array.from(o, f)` takes an object with a `length` that has a name when it is exact (R-Exact). One that is not is `TSL-E305`, which says what is missing; it was `TSL-E214`. `//@ exact o` opens it, with its entry in the report.
- **Where:** `judgeRecord` in `external-operands.ts` reads such a record as one that is written at the call: the `length` is checked as a number, the indexes are handed on unchecked. `readByIndex` (same file) names the operand that must be exact; `exact.ts` asks for it. Lists, sets, maps, strings and tuples are not asked.
- **Look here first:** whether a value can have an index that its type does not declare and still count as exact. Refused by rules that were there before: a later write of an index or of `length` (E314), `Object.assign` (E313), a write in the callback (E302), a getter and `__proto__` (E214), a list at `{ length: number }` (E305). An interface or a class does not pass TypeScript for `Array.from` (no index signature), so neither comes here.
- **Rows:** front: 15 accepted, 20 refused, each with its code. Translate: 19 functions equal to Node in real Lean for each whole length (0, `-0`, negative and `NaN` among them); a fraction as the `length` ends the run with `nonIntegral`, a fraction at an index does not.
- **No row:** a `length` of 2^32 or more. Node throws a `RangeError`; the model has no greatest list, which is realm assumption 9, in the report of each program. It is the same for an object written at the call; this task changes nothing there.
- **An older test follows:** in `container-of-a-claimed-record`, `fromObjectOther` and `fromObjectIgnored` are accepted now. That test only elaborates them, as it does `fromObject`, since an external has no value there.
- **Hand mutants:** 9, all killed. Three survived at first and have rows now: each field checked and not only the `length`, any use in the place of `iterate`, and a call that has a model. The first is killed by the comparison with Node alone, not by the unit test.
- **Specs:** 007 §6 (one clause), the row `TSL-E305` of 008, 013 §3; CCR-EL-805.
- **Runs on 678dcf494:** type check of the packages and of the tests clean; `record-tsir --check` 606 recordings; the corpus 161 files byte-identical; nine translate test files that lower `Array.from`, and the guard of the front end, 74/74; front hygiene, imports, callers and fixture types ok. Of 14 test files about the lists and the gate, `tests/gate.test.ts` had one red row, a race in that test that T-P6-798 repairs; alone it was green four times.
- **Not run yet:** the whole suites of tsir and front. They are in the queue, behind the landings; their numbers come in an entry of their own, and `done` waits for them. The whole suite of translate is left to the gate.
- **Neighbour:** T-P6-261 changes other lines of the `external-lossy-arguments` fixtures. Whoever lands second runs both tests of that name and makes the recordings again.

### 2027-01-01T02:00Z · obj-O7-rev-421 · review → review (change requested by ae7abec53ee039d37; code 89785d13c)
- **The fault:** an object that is not exact was accepted when its type was a union of a text and a record (`string | Keyed`), without a callback. Lean then proved a false equality. The union's record was judged as read by index, and nobody asked that the operand is exact. 228fca16a refused it.
- **Did:** `readByIndex` names the operand in each place where such an object is judged: the type itself, a member of a union, what an option holds (`holdsArrayLike`). `exact.ts` is unchanged.
- **Rows:** front: the two unions of the reviewer as parameters, with and without a callback, and a result with an index that is not declared, refused `TSL-E305`; an exact result accepted. Translate: `ofUnion`, equal to Node at the nine whole lengths. A unit row for the union, the option and a union that holds itself.
- **Mutants of the new condition:** 4, run by the reviewer on 89785d13c, all killed.
- **Spec:** 013 §3, one sentence about the union.
- **Runs on 89785d13c:** type checks clean; `record-tsir --check` 606 recordings; six near test files 204/204.
- **The reviewer:** nothing more that changes the source.
- **Open:** the whole suites of tsir and front, once on this source: in the queue, or in the gate of the landing place that takes the head (order of the coordinator). Which run it was and its numbers follow in the next entry; `done` waits for them.

### 2027-01-01T02:10Z · obj-O7-rev-421 · review (head 6990550b6; the numbers of the two whole suites)
- **One commit more, in a test only:** in `array-like-by-name.test.ts` Lean chooses the absent element by its type. `value-printer-guard` was red, since the test wrote the word itself. The reviewer has read it. All 24 guard test files: 465/465.
- **The whole suites of tsir and front:** they ran once, in the gate of landing place 2 (a7951d5ea849e3dc6), as the coordinator ordered, and not by me. Its head is 2976c191f: main 46b0d716f with this task and T-P6-312. As that place reports: tsir 2,709 of 2,709 (62 files), front 22,907 of 22,907, all recordings fresh.
- **Still running there at this entry:** translate, cli and drt.
- **Next:** `done` by ae7abec53ee039d37.

### 2027-01-01T02:24Z · obj-O5 · review → done (source head 6990550b6)
- **Verdict:** approved. The one fault that I found, at 290674a97, was a false equality proven by Lean for a union of a text and a record; 89785d13c repairs it, and the union is refused `TSL-E305` unless the value is exact.
- **Run by me:** my programs for the fault on 290674a97 and again on 89785d13c; four mutants of the repaired condition, all red; the two array-like tests and their neighbours on 6990550b6, 50 of 50. main does not have the fault: f358ffd7d refuses those programs.
- **Compared by me:** `packages/tsir/src`, `exact.ts` and the two array-like tests are the same on 6990550b6 and on 2976c191f, the head that the gate ran.
- **From the gate of landing place 2, not run by me:** tsir 2,709 of 2,709 and front 22,907 of 22,907 on 2976c191f. **From the author, not run by me:** the nine first mutants, the recordings and the corpus.
- **Not finished at this entry:** translate, cli and drt whole, in the same gate. The merge waits for them. `pnpm check` was not run.
