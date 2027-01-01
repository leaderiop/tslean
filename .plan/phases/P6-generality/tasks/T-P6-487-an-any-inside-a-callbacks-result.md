---
id: T-P6-487
title: "An `any` inside the result of a callback is refused with a reason about a record"
phase: P6
lane: front
status: done
owner: obj-O7
claimed_at: 2027-01-01T06:06Z
size: S
priority: normal
depends_on: [T-P6-334]
human_gate: null
touches:
  - "packages/front/src/lower/expr/callback-place.ts"
  - "packages/front/src/lower/expr/demanded-type.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/fixtures/panic-any-given-back/**"
  - "fixtures/provenance/packages_front_test_fixtures_panic-any-given-back.md"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/any-given-back-by-a-callback.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/changes/CCR-EL-825.md"
  - "packages/front/test/element-of-narrowed-unknown.test.ts"
  - "packages/front/test/fixtures/element-of-narrowed-unknown/refused.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-825
---

# T-P6-487 — A callback that gives an `any` back, at any depth, is refused for the `any`

> **Filed 2026-12-28T08:26Z under PROTOCOL §16** by obj-O1-rev-401, a slice of O9, on the coordinator's order. Found by agent a868d9042a7000864 in the review of the repair of T-P6-334 (f923f9d30).

## Goal
A call whose callback gives back a type with an `any` anywhere in it is refused with the reason that the program without T-P6-334's rule had: it names the `any`, or the part of the type that cannot be read.

## Why
T-P6-334 types a call by the type its place demands when the checker's own type of the call has no TSIR type. That is meant for a result that is inferred too narrow (`kids: never[]`). A result with an `any` has no TSIR type either, so the place decides, and the later flow check refuses the call with a reason about a record that the program does not have. The repair in T-P6-334 asks only the inferred type itself.

`v` is `unknown`, proved a list by `Array.isArray(v)`:

| callback | demanded | before T-P6-334 | with it |
| --- | --- | --- | --- |
| `v.map((x) => x)` | `readonly unknown[]` | `TSL-E100` | `TSL-E100`, repaired |
| `v.map((x) => [x])` | a list of `unknown` values | `TSL-E100` | `TSL-E305` |
| `v.map((x) => ({ x }))` | `unknown[]`, `{ x: unknown }[]` | `TSL-E214` | `TSL-E305` |
| `v.map((x) => ({ x, k: [] }))` | a list of `unknown` values | `TSL-E116` | `TSL-E305` |

A wrong text, no wrong result: each is refused before and after. Where the `any` comes from `JSON.parse` inside a record or a list, the reason is `TSL-E100` and fits.

## Read first
- `demandedResult` in `packages/front/src/lower/expr/callback-place.ts`; `libraryCallFlowRefusal` in `packages/front/src/lower/call-flows.ts`, which writes the reason that does not fit

## Instructions
1. The class is an `any` anywhere in the callback's result: in a list, a record, a union, a type argument, at any depth, also in a type that contains itself.
2. The forms T-P6-334 accepts stay accepted, `{ ...q, kids: [] }` in all its places, also where another field of the record is refused for a reason of its own.

## Acceptance criteria
- [x] A row for each form of the table, and for an `any` in a union and in a type argument, red before
- [x] No status of a fixture program changes, and the list of the codes and texts that change is in the handoff
- [x] No recording changes

## Handoff notes
2027-01-01, obj-O7. `libraryCallFlowRefusal` asks first whether the callback gives back a type with an `any` in it (`callback-place.ts#anyGivenBack`, `holdsAny`), and then the code is `TSL-E100` with the type: "the callback gives back `any[]`, which has an `any` in it". The search goes through unions, intersections, type arguments, members, index types and the parameters and results of functions. It knows each type it saw and ends after 500 types: for a type that grows without end and has no `any` up to there, the old reason stays. Of a type of the library it reads the type arguments alone, since its own members have an `any` somewhere. A method of a class is no field of the value and is not read (review: agent ab8aa09ce4c03d8c2).

**What changes.** Only refusals, and only their reason. For a callback whose result holds an `any` inside of something:

| callback | demanded | before | now |
| --- | --- | --- | --- |
| `(x) => [x]` | `readonly unknown[]` or a list of lists | `TSL-E305` | `TSL-E100`, `any[]` |
| `(x) => ({ x })` | `unknown[]`, `{ x: unknown }[]` | `TSL-E305` | `TSL-E100`, `{ x: any; }` |
| `(x) => ({ x, k: [] })` | a list of `unknown` | `TSL-E305` | `TSL-E100`, `{ x: any; k: never[]; }` |
| the same in a tuple, a nested record, a union, an intersection, a type argument, an index type, a mapped type, a function's parameter or result, with `flatMap`, or as an argument | | `TSL-E305` | `TSL-E100` with the type |

Unchanged: an `any` alone (`TSL-E100` before too), a result without an `any` that goes to another type (`TSL-E305`), and the accepted forms of T-P6-334 with `{ ...q, kids: [] }`. No code, status or text of a program in `fixtures/` changes: all 616 recordings, the 161 files of the corpus and the 54 goldens are what the front end gives. So the list for the fixture programs is empty.

Ran: the 26 rows of `any-given-back-by-a-callback.test.ts` (17 are for the new reason); with the callers of the changed functions and the guards 562 green; before the rebase 86 files of the front end (4,471 tests) and 11 of 11 hand mutants killed. Not run: the whole suites of front, translate, cli and drt. `source-readers` was red once, because the search spread a list of types into `push`; it uses `pushAll` now.
- **After the review (place 2):** `lower-panic-fixtures` was red: no swept fixture reached 11 of the new reads. New fixture `panic-any-given-back`, the last target, with 8 calls that are refused and one that is accepted; no lost read accepts one of the 8 or changes the accepted one. The row, the list of pairs and the 13 sweeps of the target are green. Not run: the other targets of that file and `lower-panic-queries`, which the gate runs. Tests only.

### 2027-01-01T10:59Z · obj-O7-rev-421 (reviewer) · review → done (f2bf636b9)
- **Read:** the whole difference of source, tests and specification, the repair 2581ebdcc, and the swept fixture with its pairs and its provenance. The new question is asked only after the relation has refused, so it can accept nothing. Two findings were repaired: the refusal is recorded like the others, and a method of a class is no field.
- **Own programs:** 169, on the base and on the branch. No status changes; each difference is TSL-E305 to TSL-E100 at the same place.
- **One remark, left open:** a get accessor of a class is no field either, and `isOfClass` asks only for a method. So a getter of type `any` beside a field that does not relate changes the reason of the refusal. No task is filed.
- **Run by me:** on fa0ffd4e2, the scans, the list of pairs and the new pairs of the panic sweep, 16 tests green. The commit after it adds the provenance file only.
- **Suites: run by landing place 2, not by me,** on 039dde16b (main ee4b98b33 with T-P6-487, 502, 728, 230 and 236), where the commits of this task are 536481ac3 and five others with the same patches. At 11:58 local time, before the gate had ended: front 406 files and 23,666 tests green, the four `lower-panic` files among them; cli 128 and 3,125 green; drt 51 and 1,114 green, 1 skipped. Translate 464 files with one red test, of T-P6-236. Two files of time limits, `changed-built-in-table` and `cli/drt.test.ts`, were red at a load of 99 to 126 and green alone.
- **Open at this time:** the tests of the scripts and some script checks of that gate. Place 2 merges only when they are green.
- **Not run:** `pnpm check` (the sentinel, §9.2); mutation tests.
