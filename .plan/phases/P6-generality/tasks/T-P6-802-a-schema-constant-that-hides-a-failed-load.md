---
id: T-P6-802
title: "A constant that only carries a schema can hide that its module fails to load: an import cycle, a schema that Effect refuses to make, a getter or an iterator that the type hides"
phase: P6
lane: front
status: done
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
  - "packages/front/src/adapters/effect-schema.ts"
  - "packages/front/test/schema-load.test.ts"
  - "packages/front/test/fixtures/schema-load/**"
  - "packages/front/test/fixtures/panic-schema-load/**"
  - "fixtures/provenance/*schema-load*"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "tests/import-layers.test.ts"
  - "vitest.config.ts"
  - ".plan/reports/P6-open-task-uses/README.md"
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

### 5. `toTaggedUnion` runs the function of a `suspend` that is a member: silent

Found in the review of step 1. Without a cycle:
```ts
import * as S from "effect/Schema"
export const x = S.Union([S.TaggedStruct("A", {}), S.suspend(() => B)]).pipe(S.toTaggedUnion("_tag"))
export const B = S.TaggedStruct("B", {})
```
Node: `Cannot access 'B' before initialization`. With: no code. Without: `x` is TSL-E214; with the name `Schema` no code either. The same with the union handed to `S.toTaggedUnion("_tag")(…)`, with the member under a name, with a function that throws, and through an import cycle. A `suspend` inside a field of a member is not run.

No program that we hold was found to use one of the failing forms: qadi a3ac039a and `fixtures/generality` were searched by text. qadi calls `toTaggedUnion("_tag")` and `isPattern(SEGMENT_PATTERN)` in forms that are right: they must stay wiring.

Import cycles were searched by following the imports (not `import type`) from file to file: qadi a3ac039a has none among 588 files, 35 of them with schema constants. This repository has 13 among 4293 files, and no file of them imports `Schema`. The search does not follow `require`, `import()`, or the `paths` of a tsconfig beyond the names of workspace packages.

T-P6-640 (done) has the general question: a module whose loading throws or has not ended. In the cases above no such entry was looked for; the builder checks first whether the report of `seven` has one.

## Plan

1. The rule of TSL-E249 is asked for constants that only carry a schema, as for plain ones.
2. A schema constant that reads a name which is refused is refused TSL-E217, as a plain constant is. That covers 3 and 4 where the holder has a code. What it costs in qadi is measured first.
3. The rule is turned round (decision of the coordinator, 2027-01-01, after the fifth silent case found one by one): a schema constant is wiring only if each part of it is known to be quiet: the function that is called, its arguments, and what these hold, such as the function of a `suspend`. Quiet means that it runs no code of the program and cannot throw while the module loads. Everything else gets a code. What is listed is what is known to be quiet, or the conditions under which it is, read from `dist/Schema.js` and `dist/SchemaAST.js` of `effect` 4.0.0-rc.117; no list of what runs or throws decides. So `toTaggedUnion` and `isPattern` stay wiring where what they are given shows that they are safe, as in qadi. If an honest doubt is left about a module that may not load, it is a line in the report of assumptions, by T-P6-640.
4. Step 1 (the cycle) may land alone first, once it covers case 5.

## Acceptance criteria

- [x] `npx vitest run packages/front/test/schema-wiring-origin.test.ts` → exit 0, red before the fix: each of the four programs, with `import { Schema }` and with `import * as S`, has a code or an entry on the constant that fails
- [x] Each construction of step 3 is a row, once in a form that Node loads and once in a form that it does not, compared with Node
- [x] Each form of case 5 has a code in both spellings, and a `suspend` inside a field of a member stays wiring
- [x] A function of Effect that is on no list has a code: a row with one that the list does not name
- [x] An import cycle that Node loads (the early read stands in a function or in `Schema.suspend`) keeps its wiring
- [x] No wiring that loads in Node is lost: qadi before and after, each moved declaration with its reason
- [x] The limits sentence of EL-COMP-011 §6 names only what is left, and says for each whether it is silent
- [x] Hand-applied mutants of the new rules are killed (two live, accepted in the review: see the last entry)
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T03:45Z · obj-O5 · taken over from obj-O6
- By order of the coordinator: obj-O6 is held by the repair of T-P6-288. The cycle part was begun by obj-O6 (b6e35ed47, branch tsl/T-P6-802).

### 2027-01-01T07:02Z · obj-O5 · handoff
- **Head:** 959116cfd, eight commits with source or tests on 934308527 (T-P6-803): the cycle part of obj-O6, the rule (c34bf8a63 before the move), what the review found, F7, the repair for a guard (aef9c58f4, the last with source), the list of the sweep (ae9063c22), and rows (7b076542d, 959116cfd). Frozen by the coordinator.
- **The rule:** a constant that only carries a schema is `typeOnly` only where it is known that Effect makes the schema. `adapters/effect-schema.ts` lists the functions that throw nothing and their conditions; what a name holds is read at its initializer.
- **Found by a4acaf9379d5cf3d7 and repaired:** an object or a list that the code of a file writes (F1), an enum with two declarations (F2), a record whose value is encoded to an optional one (F4), a schema that reads an accepted constant such as `24 * 60 * 60` (F5), a record with one literal key twice, messages that did not name the cause, and a constant that is refused after the lowering (F7).
- **Also:** a sum or product of literals in the call (`"M" + "1"`) is quiet. In `schema-tagged-struct` of `translate`, `MA` was refused before this task, and `MU`, which reads it, had become TSL-E217. Both are `typeOnly` now, so its recording changes; the landing place makes it.
- **qadi (core, http, react, audit), measured:** 15 constants were `typeOnly` and are TSL-E217 now, nothing else changed.
  - `QadiHttpError.ts`, 12, for the table `ENFORCEMENT_ERROR_WIRE`: AccessDeniedRefused, UndischargedObligationRefused, SubjectExtractionRefused, AttributeResolveErrorResponse, RelationshipResolveErrorResponse, DecisionHistoryUnavailableResponse, CustomPredicateErrorResponse, SignatureHistoryUnavailableResponse, MissingActionResponse, MissingResourceResponse, MissingResourceIdResponse, PolicyTooDeepResponse. They come back with T-P6-810.
  - `HydrationEngine.ts`, 3, for `AllowEntry` and `DenyEntry`: DehydratedEntryWire, DehydratedDecisionsWire, Envelope. They come back with T-P6-809.
- **Random schemas,** before F7, which does not touch the rule: 32,500 constructions compared with Node on effect 4.0.0-rc.117 and 4.1.2, on the states after the move to T-P6-803. None throws without a code. About 3 % of the constructions that Node makes lose `typeOnly`.
- **Silent on main and still silent, named in EL-COMP-011 §6:** functions that only arrange values and throw, and limits that are not finite (T-P6-806); a value whose type wrongly says that it is a schema (T-P6-810). Of 136 programs of a7fb9eca0ca867727, none has a code on the base and loses it here.
- **The sweep of panics:** `effect-adapter` makes the same reads as before; an earlier fixture reaches two of the lines first now, so these two pairs left its list.
- **Hand mutants,** run against `schema-load`, `schema-cycles` and `schema-wiring-origin`: 68 on 0bb849500, where 16 lived. On e3b9b9e57 eight still lived. For these eight I looked for programs in Node, and ran them again with the rows of 7b076542d, against `schema-load` alone:
  - Hid a failed load, and have a row now: `name that reads itself taken` (`reads-itself`), `static class quiet` (`static-member`), `record: no optional` (`recordOfDefault`; the pinned release throws).
  - Only changed the code or refused more, and have a row now: `name not quiet: local taken` (`in-a-namespace`), `missing row is always lost` (`TITLE` in `parts.ts`).
  - Hid a failed load, and has a row since 959116cfd: `computed method quiet` (`nameOfAMethod`, `{ [boom()]() { return 1 } }`). The expression that makes the name runs while the module loads. The reviewer found it; my 13 programs only ran the method itself. Red now.
  - Lives, and no program tells it apart: `missing row is accepted`. A schema waits only for constants of a module, and in a whole extraction each of them has a row.
  - Lives, and I found no program among ten, which is a search and no proof: `reads itself has no doubt`. What reads itself outside a function is refused before, in `isNameQuiet`, and inside a `suspend` it is no early read.
- **After the reading of e3b9b9e57 (aef9c58f4):** `tests/builtin-facts-guard.test.ts` was red. The field `form` of a schema is `shape` now, and the list of methods that only read a list is gone: `onlyReadsList` reads the row of the method in the catalogue. It takes the seven methods of the list and `flat`, `toReversed`, `toSpliced`, `with`, `toString` and `toLocaleString`. The reviewer removed each of its three conditions and no test noticed; 7b076542d has a row for each (`written-taken`, `written-in-a-callback`, `written-value-of`), and each mutant is red now.
- **Panic sweep:** on ae9063c22 the four `lower-panic` files, `scale-sweep` and `recurring-panic-reads` are green, 699 of 699. Before it one pair was missing from `SWEEP`: `panic-schema-load` reaches `canonicalSymbol` since it has a second file.
- **Reviewed:** a4acaf9379d5cf3d7 said yes to the source of e3b9b9e57 and of aef9c58f4, without a finding.
- **Also run:** on aef9c58f4 every guard file, `schema-cycles`, `schema-wiring-origin`, `panic-survivors`, `import-layers`, the adapter boundary and `mutation-scope`, 647 of 647, and the front hygiene step. `schema-tagged-struct` and `name-capture` of `translate` are green with the new recording.
- **The box of the mutants stays open,** since two live. The reviewer decides whether the reasons are enough.
- **Not run by me:** the whole suites, `pnpm check`. Place 2's gate is the run that counts (PROTOCOL §9.2).

### 2027-01-01T07:31Z · obj-O1 (reviewer) · review → done (2f8ec9b17)
- **Read:** the whole source up to e3b9b9e57, then each difference up to 2f8ec9b17. The last commit with source is aef9c58f4; after it only tests, fixtures and this file change. No finding is left.
- **Own checks:** programs of mine in Node on effect 4.0.0-rc.117 and 4.1.2 and through the front, in both spellings. qadi at e3b9b9e57 against 58a7861ff, 4,449 rows: exactly the 15 constants of the handoff change, `typeOnly` to TSL-E217.
- **Box of the mutants, ticked with two that live:** `missing row is accepted` (each constant that a schema waits for has a row in a whole extraction) and `reads itself has no doubt` (ten programs of the author and a reading of the code, no proof). Four others of the last survivors hid a failed load and have rows; I saw `computed method quiet` and the three conditions of `onlyReadsList` go red here.
- **Silent still, named in EL-COMP-011 §6:** a limit that is not finite and a text function that throws (T-P6-806), and a value whose type wrongly says that it is a schema (T-P6-810).
- **Suites: run by landing place 2, not by me.** On 7a670513d (main with T-P6-803, aef9c58f4 and the recording) one file was red, `lower-panic-fixtures`, for the pair that ae9063c22 adds. On the merge head b03869ac5 all 23 checks are green: front 399 files, 23,393 tests (15 files run there, the others taken over from green runs); translate 460 files, 5,861; cli 125 files, 3,100; drt 51 files, 1,114 and 1 skipped. Of the recording of `schema-tagged-struct` place 2 says that only `MA` moves against main, to `typeOnly`; I did not open it.
- **Not run:** `pnpm check` (the sentinel, §9.2) and mutation tests. Left to the check of main: `tests/declared-inputs.test.ts` and `tests/noted-extractions-traced.test.ts`.

### 2027-01-01T10:35Z · obj-landing-1 · note, the task stays done
- **A later repair of its test:** with `TSL_TEST_FRESH=1`, as in the complete check of main, rows of `schema-load.test.ts` extracted the whole project once for each file and ran past their limit; now each row asks once (5dcc82082). Made by obj-O3, who ran the file green both ways, 79 s and 272 s. Read by a868d9042a7000864, who said yes and did not repeat the runs. A first commit, c3b478089, mended one row only and did not land. It lands under this task, whose row it is; it came up in T-P6-817, which is still in review.
