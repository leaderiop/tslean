---
id: T-P6-801
title: "A library function that hands out a part of a schema is not quiet: `Struct.get(\"make\")` runs code of the program at load without a word"
phase: P6
lane: front
status: done
owner: obj-O6
claimed_at: 2027-01-01T03:10Z
size: S
priority: critical-path
depends_on: [T-P6-288]
human_gate: null
touches:
  - "packages/front/src/adapters/effect-types.ts"
  - "packages/front/src/lower/expr/call.ts"
  - "packages/front/test/schema-wiring-origin.test.ts"
  - "tests/builtin-facts-guard.test.ts"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "packages/front/test/fixtures/schema-wiring-origin/**"
  - "packages/translate/test/recorded/**"
  - "fixtures/golden/tsir/**"
  - ".reports/tsl/census/**"
  - "spec/components/011-effect-adapter.md"
  - "spec/CHANGES.md"
  - "spec/changes/CCR-EL-809.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-809
---

# T-P6-801 — A library function that hands out a part of a schema is not quiet

> **Filed 2027-01-01 under PROTOCOL §16** (O1) by obj-O6, on the order of the coordinator. Found by a4acaf9379d5cf3d7 in the review of T-P6-288.

## Goal

A constant is schema wiring (`typeOnly`, no code) only when each library function in its initializer is known to run nothing of the program.

## Why

```ts
import { Schema } from "effect"
import { get } from "effect/Struct"
import { apply, pipe } from "effect/Function"
const odd = Schema.String.check(Schema.makeFilter((s: string): boolean => { throw new Error("ran " + s) }))
export const x = pipe(odd, get("make"), apply("abc"), (s) => Schema.Literal(s))
export const seven = (): number => 7
```
In Node the module fails to load. TSLean says `typeOnly` for `x`, translates `seven`, and gives no diagnostic. Before T-P6-288 the constant `x` was refused TSL-E401.

The five silent forms:
1. `pipe(odd, get("make"), apply("abc"), (s) => Schema.Literal(s))`: silent since T-P6-288.
2. `Schema.Literal(pipe(odd, get("make"), apply("abc")))`: silent before it too, as are the next three.
3. `Schema.Literal(get(odd, "make")("abc"))`
4. `Schema.Literal(apply("abc")(get(odd, "make")))`
5. `Schema.Struct({ a: Schema.Literal(pipe(odd, get("make"), apply("abc"))) })`

Found by running more forms in Node, and silent by the same rule: a schema written in place of the name `odd`; `Array.map(["abc"], get(odd, "make"))`; `Struct.evolve` with `apply`; `pipe(S.String, S.declare(isS).make)`; `Effect.runSync(Config.schema(<schema in place>).parse(…))`.

## Plan

1. The functions of `Array`, `Function`, `Option`, `Record`, `String`, `Struct` and `Tuple` that run nothing are listed by function, no longer by module. A function that is not listed has a code.
2. A library function of any other module is given no schema, also not one that is written at its place.
3. The five forms, and the neighbours found by probes, are rows, each compared with Node.

## Acceptance criteria

- [x] `npx vitest run packages/front/test/schema-wiring-origin.test.ts` → exit 0, red before the fix: each form that runs code in Node has a code
- [x] Each form is refused with a message, or gives what Node gives
- [x] No wiring that is accepted today is lost: qadi, and the files searched for T-P6-288
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T03:40Z · obj-O6 · claimed → review
- **The rule.** What a library function may do with a schema is known by function, no longer by module. The functions on the list (`ARRANGES` in `adapters/effect-types.ts`) run no more than a function that stands among their arguments, which is read, and hand out no part of a value. Any other function of `Array`, `Function`, `Option`, `Record`, `String`, `Struct` and `Tuple` is refused, whatever it is given: `Struct.get` hands out `make`, `Function.apply` runs a value.
- **`evolve`, `evolveKeys`, `evolveEntries`** run the functions inside an object or a list. It must be a literal at its place: `Struct.evolve(Struct.pick(S, ["make"]))` is refused, and so is the bare name `Struct.evolve` handed on. Found by the reviewer on the first version.
- **A function of any other module is given no schema,** now also not one written in place: `Effect.runSync(Config.schema(<schema>).parse(…))` was silent.
- **The declared signature is asked** of a function that is handed on: `pipe(S.String, S.declare(isText).make)` was silent, because there it gives a schema.
- **The message.** Most of these constants are refused TSL-E401 with the name of the function. Where the result of a library function is called, TSL-E213 now says which function gave it, in place of "callee does not resolve". The code is the same.
- **Rows:** 37 constants in `fixtures/schema-wiring-origin/library.ts`. The test imports the same file in Node and sees after each one whether code of the program ran. 25 ran some, and each has a code; 12 ran none, and each is `typeOnly`. The five forms of the task are among the 25.
- **Real programs:** no wiring is lost. qadi's `core`, `http`, `react` and `audit`, before (eb5f038a0, T-P6-288) and after: only `permissionProvenance` (TSL-E230 → E214) and `diffTraces` (TSL-E230 → E118) differ, both by T-P6-325, which this head contains. By text I searched 4,365 files of `fixtures`, `packages` and qadi, 616 of them with Effect: constants with a schema use `Struct.omit`, `Struct.assign` and `Record.keys` of these modules, all on the list. This is a search of my own; it is not the set of 6,064 files of T-P6-288.
- **Mutants by hand:** 21, 20 killed. `Option.getOrThrow` on the list survives: alone it opens nothing that I know of, because a function of a schema cannot get into an `Option` (`odd.make`, `Struct.get` and `Array.head` are refused, also in a lambda). It stays off the list, as it hands out a part.
- **Known refusal too many:** a function of these modules that is on no list, also where it would be harmless, such as `Array.filter` or `Option.getOrElse` in a constant that holds a schema. It has a code at its line.
- **Three constants of qadi have another code in the end-to-end figures than in the census** (asked by the coordinator, for T-P6-288): `sameObligations`, `decodeReply`, `decodeWire`. The census lowers one file at a time, so a name from another file has no declaration there and is TSL-E213. The whole core as one project reaches the schema behind the name, and its code (TSL-E305, TSL-E107, TSL-E107). Both reports say in their heads that they open the program differently (T-P6-512).
- **Lists of tests:** an exemption in `builtin-facts-guard` for the functions of Effect's `Record`, and `call.ts` as an importer of the adapter in `t-p5-08-adapter-boundary`.
- **Not run by me when I write this:** goldens (`gen-tsir-goldens --check`) and recordings (`record-tsir --check`) wait in the queue; the other five packages of qadi are being compared; whole suites and `pnpm check` are left to the gate and the sentinel.
- **Reviewer:** a4acaf9379d5cf3d7. He calls the source clear at 3f5f0767f. Nothing under `packages/*/src` has changed since.

### 2027-01-01T04:58Z · obj-O1 (reviewer) · review → done (58a7861ff)
- **Accepted.** One finding on the first version, 47a68a8fd: `Struct.evolve` and its family run the functions inside an object that is handed to them by a name. It is closed in 3f5f0767f, and the source of this task is unchanged since.
- **Read:** the rule, the 37 rows with Node beside each, the spec, and the two exemptions in the guards. They are right: the list holds functions of Effect's module `Record`, not members of a built-in.
- **Mutants** are the author's, 20 of 21 killed; I did not repeat them. The one that survives, `Option.getOrThrow` on the list, is explained, and the function is not on the list.
- **What the rule does not cover:** a function of `Schema` itself that runs what it is given. `toTaggedUnion` runs a `suspend` that is a member, without a code. It is in T-P6-802, which asks of each part that it is known to be quiet.
- **Goldens and recordings,** which the author had not run, are green in the gate of landing place 1 on 58a7861ff, with the whole suites (run by it, not by me; the numbers are in the entry of T-P6-288 of the same time).
- **Not run:** `pnpm check`; its box is ticked as deferred to the sentinel (PROTOCOL §9.2).
