---
id: T-P6-492
title: "With three records in an intersection the order decides whether a function is accepted (`P & Q & R` is TSL-E108, `R & Q & P` is accepted)"
phase: P6
lane: front
status: review
owner: obj-O5
claimed_at: 2026-12-29T23:06:49Z
size: S
priority: normal
depends_on: [T-P6-488]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/test/intersection-narrows-a-field.test.ts"
  - "packages/front/test/intersection-in-every-order.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/fixtures/panic-survivors/input.ts"
  - "packages/translate/test/intersection-in-every-order.test.ts"
  - "packages/translate/test/intersection-narrows-a-field.test.ts"
  - "packages/translate/test/fixtures/intersection-in-every-order/**"
  - "packages/translate/test/fixtures/intersection-narrows-a-field/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/016-construct-coverage.md"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
---

# T-P6-492 — An intersection in every order has the same outcome

> **Filed 2026-12-28T09:36Z under PROTOCOL §16** by obj-O1-rev-430, a slice of O5, on the coordinator's order. Found while the second train was reviewed; the same at bd3f31494 (main) and at 10eefad43.

## Goal
An intersection of records is accepted or refused in every order of its members alike, with the same fields.

## Why
`A & B` and `B & A` are one type in TypeScript, and so are the six orders of three members. We refuse some of them and accept the others. The refusals are too many; no wrong result was seen.

Seen at a623eb4e5, `x: <the intersection>` as the only parameter of a function that returns 1:

```ts
interface P { readonly f: { readonly n?: number } }
interface Q { readonly f?: { readonly n: number | undefined } }
interface R { readonly f: { readonly n: number | undefined } }
```

```ts
interface P { readonly f: "a" }
interface Q { readonly f: string }
interface R { readonly f?: "a" }
```

| order | first program | second program |
| --- | --- | --- |
| `P & Q & R` | TSL-E108 | accepted |
| `P & R & Q` | accepted | accepted |
| `Q & P & R` | TSL-E108 | accepted |
| `Q & R & P` | accepted | TSL-E108 |
| `R & P & Q` | accepted | accepted |
| `R & Q & P` | accepted | TSL-E108 |

The message is `conflicting types for property f` each time. In 1,000 random modules with two or three members, 20 differed between one order and its reverse.

## The likely place (read, not tried)
`mapIntersection` in `packages/front/src/types/map-type.ts` merges the members one after the other, and `narrowerField` (T-P6-438) keeps one of two fields whole: its type and whether it may be absent. In the refused orders the first two members that meet have the narrower type in the field that may be absent, so neither field holds alone. The third member, which has both, comes too late.

A value of an intersection is a value of every member. So the narrowest type and the strictest presence may come from two different members. If that is right, the refusal with two members (`P & Q` of the first program) is one too many as well.

## Instructions
1. The two programs in all six orders as rows, red.
2. Choose the type of a field and its presence from all members, not from two at a time. An optional field that admits a present `undefined` (`f?: T | undefined`) is a presence of its own: see `freedom`.
3. Sweep: fields that differ by a literal and its wide type, `| undefined`, `| null`, an optional member, `readonly`, a tuple, a function and a record of another file; two, three and four members; every permutation.
4. Where no member has the narrowest type (`"a" | "b"` and `"b" | "c"`), the refusal stays, in every order.

## Acceptance criteria
- [x] Every order of the members gives the same outcome and the same fields, shown by the sweep over the permutations
- [x] The two programs are accepted in all six orders, or the task says why each order must refuse them
- [x] For each newly accepted form a function that reads the field agrees with Node, run over Lean
- [x] What changes in the recorded programs is listed

## Handoff notes

### 2026-12-30T02:50Z · obj-O5 · claimed → review
- **Did:** `mapIntersection` collects the fields of one name from all members and merges them at once (`fieldOfAll` in `map-type.ts`, in the place of `narrowerField` and `freedom`). A field is optional, or holds `undefined`, only where every member allows it. Its type is the one whose every value, but `undefined`, is a value of the others. Where no member has that type, TSL-E108 as before, in every order.
- **The two programs** are accepted in all six orders. So is `P & Q` of the first one: the refusal with two members was one too many.
- **Newly accepted:** the narrower type in the field that may be absent (`{ f?: 1 } & { f: number }`). `freer` of the fixture `intersection-narrows-a-field` moved from the refused ones to those that run. In the new fixture `intersection-in-every-order` ten functions read such fields (records, texts, a list, a function, `null`, four members) and agree with Node in the real Lean compiler; a wrong answer is rejected.
- **Sweep, not in the repository:** 260 random intersections of two to four members out of 19 types and five presences, each in every order, with and without `exactOptionalPropertyTypes`. No group is accepted in one order and refused in another; before the change 38 of 260 differed. 9 groups are refused in every order, but the first refusal that is met has another code (`TSL-E103`, `E116`, `E123`), for the members are read one after the other. The accepted fields compared with those of TypeScript: without the option all 181 equal, with it 175 of 180. In those five TypeScript 7 gives `true | undefined` for `{ f?: true } & { f: boolean } & { f?: boolean | undefined }` though the second member allows no `undefined`; ours is `true`, which every value of the intersection has.
- **`void`** holds `undefined` and more: `{ v: void } & { v: undefined }` is `undefined`. A first version lost that, and the recording of `unsound-programs` showed it.
- **What changes in the recorded programs:** nothing but the two fixtures of this task. All recordings were made again.
- **Tests:** `packages/front/test/intersection-in-every-order.test.ts`, 36 intersections in every order, with and without the option. Without the change 27 of the first 48 rows are red.
- **Mutants:** by hand, one for each condition of the rule. Those that lived have a row now, or their condition went out because nothing reaches it. Left out in the last commit: `defined.length < parts.length`, without which the answer is the same.
- **Specification:** EL-COMP-016, the row of `IntersectionType`.
- **Whole suites:** in the gate. **Flakes:** none. **Baseline-only:** no.
- **Checks** on 435b17315: record-tsir --all writes nothing; the four Lean-backed and one other translate file, three front files and the lower-panic files, 12 files, 721 of 721.

### 2026-12-30T03:50Z · obj-O5 · after the first review of e9ba2753d
- **The field and its read had two types** (found by the reviewer): under `exactOptionalPropertyTypes` the checker reads `{ f?: true } & { f?: boolean | undefined } & { f: boolean }` as `true | undefined`, the record had `true`, and Lean rejected the whole module. The field now holds `undefined` where the checker's type of the property of the whole intersection does (`read` in `fieldOfAll`).
- **So the field is not the same in every order there, and the first entry is wrong to call it a quirk without effect.** The checker itself depends on the order: with the wide member before the required one it reads `undefined`, with the required one first it does not. Each order is accepted, and its field is as it is read. The rows `AS_READ` hold that. The acceptance criterion "the same fields" is met except for these.
- **Compared with TypeScript again,** now each order and not only the first: 1892 with the option and 1916 without, all equal.
- **A type parameter whose argument holds `undefined`** (`{ f: T | undefined } & { f: T }`) was newly refused; it is accepted again, in both orders, with the field of `T`.
- **Over Lean:** the program `intersection-in-every-order/exact`, six functions, agrees with Node; a wrong answer is rejected.
- **A loss that stays:** such a record where a member of it with a text enum is wanted (`const plain: { f: "a" | "b" } = v`) is TSL-E512, for `"a" | undefined` has no conversion to the enum. All of it was refused before the task.
- **Mutants:** one for each new condition; two conditions went out because nothing reaches them.
