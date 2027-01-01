---
id: T-P6-802
title: "A constant that only carries a schema can hide that its module fails to load: an import cycle, a schema that Effect refuses to make, a getter or an iterator that the type hides"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2027-01-01T03:27Z
size: M
priority: critical-path
depends_on: [T-P6-801]
human_gate: null
touches:
  - "packages/front/src/adapters/effect-types.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/load-order.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/schema-cycles.test.ts"
  - "packages/front/test/fixtures/schema-cycles/**"
  - "fixtures/provenance/packages_front_test_fixtures_schema-cycles.md"
  - "packages/front/test/schema-wiring-origin.test.ts"
  - "packages/front/test/fixtures/schema-wiring-origin/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/golden/tsir/**"
  - ".reports/tsl/census/**"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/CHANGES.md"
  - "spec/changes/CCR-EL-810.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-810
---

# T-P6-802 — A constant that only carries a schema can hide that its module fails to load

> **Filed 2027-01-01 under PROTOCOL §16** (O1) by obj-O1, on the order of the coordinator. Found in the review of T-P6-288. It is built directly after T-P6-801.

## Goal

A constant is schema wiring (`typeOnly`, no code) only when nothing known says that its initializer fails while the modules load.

## Why

`typeOnly` leaves a constant out without a code, and the other functions of the module are translated. T-P6-288 accepted four limits of that. Each was compared on 2027-01-01 with the tree without it (4180aaa0a) and with Node. "With" is T-P6-288 and T-P6-801 (3f5f0767f). In each case Node fails to load the module.

### 1. An import cycle: silent

```ts
// a.ts
import { Schema } from "effect"
import { fromB } from "./b.ts"
export const baseA = Schema.String
export const x = Schema.Struct({ a: fromB })
export const seven = (): number => 7
// b.ts
import { Schema } from "effect"
import { baseA } from "./a.ts"
export const fromB = Schema.Struct({ a: baseA })
```
The same in the other spelling:
```ts
// a.ts
import * as S from "effect/Schema"
import { fromB } from "./b.ts"
export const baseA = S.String
export const x = S.Struct({ a: fromB })
export const seven = (): number => 7
// b.ts
import * as S from "effect/Schema"
import { baseA } from "./a.ts"
export const fromB = S.Struct({ a: baseA })
```
Node: `Cannot access 'baseA' before initialization`. With: no code anywhere, `seven` translated. Without: `baseA` is TSL-E401; with `import * as S from "effect/Schema"` all three constants have a code (E401, E214, E214). The same cycle of plain numbers (`baseA = 3`, `fromB = baseA + 1`) is refused TSL-E249 in both trees.

### 2. A schema that Effect refuses to make: silent

```ts
import * as S from "effect/Schema"
export const x = S.Tuple([S.optionalKey(S.String), S.Number])
export const seven = (): number => 7
```
Node: `A required element cannot follow an optional element`. With: no code anywhere. Without: `x` is TSL-E401; with the name `Schema` no code either. The same holds for `TupleWithRest`, for `toTaggedUnion` with two equal tags (`Duplicate discriminant: A`) and for `TemplateLiteral` with a struct as a part. `isPattern(new RegExp("("))` keeps its TSL-E205.

### 3. A getter that the declared type hides: the constant loses its code, the holder keeps one

```ts
import { Schema } from "effect"
interface Has { readonly schema: typeof Schema.String }
const has: Has = { get schema(): typeof Schema.String { throw new Error("getter") } }
export const x = has.schema
```
With: `x` is `typeOnly`, `has` is TSL-E214 and `Has` TSL-E107. Without: `x` is TSL-E107 too. `Schema.Struct({ a: has.schema })`, `Schema.Struct(fields)` and `Schema.Struct({ ...fields })` lose the code of `x` only with `import * as S`. For a number, `x = has.n` is refused TSL-E217 in both trees.

### 4. An iterator that the declared type hides: as 3

```ts
import * as S from "effect/Schema"
class Bag extends Array<typeof S.String> { override *[Symbol.iterator](): ArrayIterator<typeof S.String> { throw new Error("iterator") } }
const bag: readonly (typeof S.String)[] = new Bag()
export const x = S.Union([...bag])
```
With: `x` is `typeOnly`, `Bag` is TSL-E121 and `bag` TSL-E205. Without: `x` is TSL-E107 too; with the name `Schema` it is `typeOnly`.

No program that we hold was found to use one of the failing forms: qadi a3ac039a and `fixtures/generality` were searched by text. qadi calls `toTaggedUnion("_tag")` and `isPattern(SEGMENT_PATTERN)` in forms that are right: they must stay wiring.

Import cycles were searched by following the imports (not `import type`) from file to file: qadi a3ac039a has none among 588 files, 35 of them with schema constants. This repository has 13 among 4293 files, and no file of them imports `Schema`. The search does not follow `require`, `import()`, or the `paths` of a tsconfig beyond the names of workspace packages.

T-P6-640 (done) has the general question: a module whose loading throws or has not ended. In the cases above no such entry was looked for; the builder checks first whether the report of `seven` has one.

## Plan

1. The rule of TSL-E249 is asked for constants that only carry a schema, as for plain ones.
2. A schema constant that reads a name which is refused is refused TSL-E217, as a plain constant is. That covers 3 and 4 where the holder has a code. What it costs in qadi is measured first.
3. The safe side is the default (decision of the coordinator): a construction of which we do not know that it cannot throw gets a code. The list names the constructions that cannot throw, or the conditions under which they cannot, read from `dist/Schema.js` and `dist/SchemaAST.js` of `effect` 4.0.0-rc.117. So `toTaggedUnion` and `isPattern` stay wiring where their arguments show that they are safe, as in qadi. A list of those that can throw would be silent again at the next function that Effect adds. Known to throw in some form: Tuple, TupleWithRest, StructWithRest, Record, TemplateLiteral, Literal, Enum, toTaggedUnion, encodeKeys, mutable, isMultipleOf, checks on `suspend`.
4. If the cycle (step 1) is ready much earlier than the rest, it may land alone first.

## Acceptance criteria

- [ ] `npx vitest run packages/front/test/schema-wiring-origin.test.ts` → exit 0, red before the fix: each of the four programs, with `import { Schema }` and with `import * as S`, has a code or an entry on the constant that fails
- [ ] Each construction of step 3 is a row, once in a form that Node loads and once in a form that it does not, compared with Node
- [ ] A function of Effect that is on no list has a code: a row with one that the list does not name
- [ ] An import cycle that Node loads (the early read stands in a function or in `Schema.suspend`) keeps its wiring
- [ ] No wiring that loads in Node is lost: qadi before and after, each moved declaration with its reason
- [ ] The limits sentence of EL-COMP-011 §6 names only what is left, and says for each whether it is silent
- [ ] Hand-applied mutants of the new rules are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T03:45Z · obj-O5 · taken over from obj-O6
- By order of the coordinator: obj-O6 is held by the repair of T-P6-288. The cycle part was begun by obj-O6 (b6e35ed47, branch tsl/T-P6-802).
