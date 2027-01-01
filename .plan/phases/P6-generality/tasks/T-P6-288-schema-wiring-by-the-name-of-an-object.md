---
id: T-P6-288
title: "An Effect function imported under the name of another is modelled as that other one; and a schema of Effect is told by the spelling `Schema.`"
phase: P6
lane: front
status: done
owner: obj-O6
claimed_at: 2027-01-01T01:14Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/adapters/effect-types.ts"
  - "packages/front/src/lower/expr/var.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/schema-wiring-origin.test.ts"
  - "packages/front/test/effect-import-names.test.ts"
  - "packages/front/test/refused-type-takes-its-users.test.ts"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/front/test/fixtures/schema-wiring-origin/**"
  - "packages/front/src/predicate-uses.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/front/test/type-predicates-named.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/panic-schema-wiring/**"
  - "packages/front/test/fixtures/effect-import-names/**"
  - "packages/front/test/fixtures/refused-type-takes-its-users-rows/schema.ts"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "packages/translate/test/recorded/**"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/Apps/**"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/qadi-e2e.json"
  - "docs/unsupported-features.md"
  - ".reports/tsl/census/generality/census.json"
  - ".reports/tsl/census/generality/report.md"
  - "fixtures/provenance/**"
  - "spec/changes/CCR-EL-806.md"
  - "spec/components/009-discriminated-unions.md"
  - "spec/components/011-effect-adapter.md"
  - ".github/README.md"
  - ".plan/KPI-GATES.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-806
---

# T-P6-288 — what belongs to Effect is told by the program's spelling

> **Widened 2027-01-01** by obj-O6, on the order of the coordinator: the first fault below is a silently wrong model, found while this task was read. What was filed
> is the second.

## The wrong model
The adapter takes the name of an Effect function from the program's import and not from the module of Effect that exports it. Both are extracted without a diagnostic (main at 37555f14c):
```ts
import { fail as succeed } from "effect/Effect"
export const w1 = (): Effect.Effect<never, number> => succeed(1)
// Node: `Effect.runSyncExit(w1())` is a failure with the error 1. The model: `pkg:effect/Effect#succeed`, a success with the value 1.
```
```ts
import { succeed as sync } from "effect/Effect"
export const w4 = (): Effect.Effect<() => number> => sync(() => 1)
// Node: the effect gives the function. The model: `pkg:effect/Effect#sync`, which runs the function and gives 1.
```
A name that is no row of the adapter (`import { succeed as good }`) is refused TSL-E401, and so is a re-export of the project under a new name.

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by `wf186-impl-T-P6-212`, from a probe of the neighbours of T-P6-212. No wrong value: a lost constant that is not reported at its own declaration, and a refusal.

## Goal
Whether a constant is Effect schema wiring is decided by what it calls, not by how the callee is spelled.

## Why
The lowering of a constant (`// Schema wiring (T-P1-16)` in `packages/front/src/lower/module.ts`) gives the outcome `typeOnly`, with no code, to every initializer whose callee text starts with `Schema.`. Measured on 2026-12-26:
```ts
const Schema = { make: (n: number): number => n + 1 }
export const own = Schema.make(3)           // typeOnly, no diagnostic: the program's own number
export const useOwn = (): number => own     // TSL-E217, "uses own, and it is not extracted"
```
```ts
import * as S from "effect/Schema"
import { Schema as Sx } from "effect"
import { Struct, Number as Num } from "effect/Schema"
export const viaS = S.Struct({ a: S.Number })     // TSL-E401
export const viaX = Sx.Struct({ a: Sx.Number })   // TSL-E401
export const viaN = Struct({ a: Num })           // TSL-E213
```
The last three are `typeOnly` when the namespace is called `Schema`. The types `typeof viaS.Type` and so on map in every spelling.

## Read first
- The branch named above; `effectApiOf` and the resolved origins in `packages/front/src/adapters/effect.ts` and `packages/front/src/origin.ts`; EL-COMP-018, *Revision 1.1*

## Instructions
1. Record the outcomes of the forms above red, with a class or an object of another package named `Schema`, a call chain (`Schema.Struct(…).annotate(…)`), a call of a call, and a constant that is no call (`const Str = Schema.String`).
2. Decide by the declared origin of the callee's root (Effect's `Schema` module), whatever names it. A constant of the program is lowered as any other.
3. Look for the same test by spelling elsewhere in `packages/front/src/lower` and settle it here when it has the same cause.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/effect-import-names.test.ts` → exit 0, red before the fix: each renamed import is the function that Effect exports, in both directions, by a namespace, through a file of the project, as a default export
- [x] `npx vitest run packages/front/test/schema-wiring-origin.test.ts` → exit 0, red before the fix: the outcome of each form
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, or each changed file is explained
- [x] `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → exit 0, or the census is regenerated and its delta explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The type of a Schema constant: T-P6-212.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2027-01-01T03:00Z · obj-O6 · claimed → review
- **What was wrong, and is not any more.** `import { fail as succeed } from "effect/Effect"` was the model of `succeed`, where Node gives a failure; `import { succeed as sync }` was the model of `sync`. Now a function of Effect has the name that Effect exports, whatever the program calls it: renamed in both directions, by a namespace, through a file of the project, as a default, by `import x = …`. A name that is no row is refused TSL-E401.
- **Real programs.** None is affected by the wrong name. I searched 6,064 files (fixtures, packages, qadi) with 853 imports and re-exports from Effect. The only one renamed to another exported name is `useAtomValue as useLibraryAtomValue` of `@effect/atom-react`, which is not modelled.
- **Other adapters** (async, await, built-ins, package types, brands) take the declared symbol; I found no other wrong name there, by reading and by probes.
- **Schema wiring** (`typeOnly`, no code) is told by what a constant holds: a type and the key property that are both declared in Effect's `Schema` module. And making it must run nothing unknown of the program. The rules are in EL-COMP-011 §6, CCR-EL-806. Before, `const x = pick(3)` was wiring when the text began with `Schema.`, also where it throws at load.
- **Limits, also in the spec.** `typeOnly` does not promise that the module loads: a schema that Effect refuses to make, a getter or an iterator that the declared type hides, an import cycle, and a function of a schema that `Struct.get` reads and that is called.
- **Refusals too many that I know of:** `Schema.X.pipe(HttpApiSchema.status(404))` in a constant, since the modules under `effect/unstable` are not read; a tag that is put together, `Schema.TaggedStruct("M" + "1", …)`; `Effect.runSync(Effect.succeed("a"))` in a pipe. Each has a code at its own line.
- **Older expectations that changed:** `RoleName` of the app `schema-alias-widening` is no longer TSL-E107 but wiring, which is right (`adapter-effect.test.ts`). `isLabel = Schema.is(…)` holds a function, and no schema, and is refused TSL-E401 where it was left out without a word (`refused-type-takes-its-users.test.ts`).
- **No known program reaches** the sentence "is a Schema or service declaration" of TSL-E217 any more. I left it.
- **qadi, before (0f4803489) and after (eb5f038a0),** four packages: 137 extracted both times. 19 schemas go from refused to `typeOnly` (`RoleName` and its like, `Policy`, twelve responses in `QadiHttpError.ts`, `Envelope`). 17 constants go from `typeOnly` to refused: each holds a function, made by `Schema.is`, `toEquivalence`, a decoder or an encoder.
- **Tests:** the two new files, 4 and 5. Seven related files, 132 of 132, on a861023ea; after it only test rows and a sentence of the spec came, and the changed test file ran again alone.
- **Mutants by hand:** 54, 53 killed. 12 of them ran on eb5f038a0: those on changed lines, and seven that had survived; six of the seven fell to new rows. The other 42 ran once, on 449648dc6, where the rest of the source was the same. `gives-some` survives (`some` for `every` over the overloads of a function): I know of no function of the `Schema` modules in this version of Effect with one overload that gives a schema and another that does not.
- **Generated:** the golden manifest, one source map, recording 63933a53…, the verify report and the digest of the corpus. In the last two only the refusal of `RoleName` is gone: 7 refusals in the apps and not 8; no claim moves.
- **Whole suites: not run by me.** As agreed with landing place 1 (ab0b6d688e5b7ff60), its gate gives whole `front` and `translate`, and the `done` comes after its numbers. `pnpm check` and the comparison of the DRT are not run.
- **Found, older, not repaired:** a call by a namespace of a namespace (`Root.Function.identity`) makes TSL-E244 refuse a class in another file. One line under O8 in `OBJECTIVES.md`.
- **Reviewer:** a4acaf9379d5cf3d7. He found four of the holes in the rule for schemas, and calls the source clear at c476f1ad2. No source has changed since.

### 2027-01-01T03:10Z · obj-O6 · correction of the handoff: five forms are SILENT
- **What the entry above calls a limit is a gap without a word.** The reviewer's program:
  ```ts
  import { Schema } from "effect"
  import { get } from "effect/Struct"
  import { apply, pipe } from "effect/Function"
  const odd = Schema.String.check(Schema.makeFilter((s: string): boolean => { throw new Error("ran " + s) }))
  export const x = pipe(odd, get("make"), apply("abc"), (s) => Schema.Literal(s))
  export const seven = (): number => 7
  ```
  In Node the module fails to load ("ran abc"), so `seven` has no value. With this task `x` is `typeOnly`, `seven` is extracted, and there is no diagnostic. **Main refuses `x` today (TSL-E401), so this form is a regression of this task.**
- Silent with and without this task: `Schema.Literal(pipe(odd, get("make"), apply("abc")))`, `Schema.Literal(get(odd, "make")("abc"))`, `Schema.Literal(apply("abc")(get(odd, "make")))`, and the first of these inside `Schema.Struct({ a: … })`.
- No program that we hold uses `Struct.get` or `Record.get` on a schema (searched by the reviewer).
- By decision of the coordinator this task lands as it is, and **T-P6-801** closes the gap at the head of the next round. Found by a4acaf9379d5cf3d7.

### 2027-01-01T03:25Z · obj-O6 · correction of the handoff: an import cycle among schema constants is SILENT
- **The limit "an import cycle" above is a gap without a word, and for some spellings worse than main.** The reviewer's program: `a.ts` has `export const baseA = Schema.String` and `export const x = Schema.Struct({ a: fromB })`, `b.ts` has `export const fromB = Schema.Struct({ a: baseA })`, and each imports the other. The modules fail to load in Node, and with this task no constant has a code. Main gives `baseA` TSL-E401 with `import { Schema }`, and all three constants a code with `import * as S` (measured by the reviewer). In a cycle of two constants that I ran myself, Node fails to load both spellings; main refuses both constants under `import * as S` (TSL-E214) and is silent under `import { Schema }`; with this task both are silent. The same cycle of two numbers is refused TSL-E249 on both sides.
- By decision of the coordinator this task lands as it is. A task of its own, directly after T-P6-801, asks TSL-E249 of constants that hold a schema too.

### 2027-01-01T03:25Z · obj-O6 · the figures of qadi
- **15 constants of its core move, and nothing else,** in the census and in the end-to-end figures: refused 503 → 506 and 509 → 512, types 371 → 368 and 312 → 309. Extracted, translated and accepted by Lean stay as they were.
- Refused → `typeOnly`, six that hold a schema: `RoleName`, `ActionName`, `EventName`, `RelationName`, `LabelName`, `Policy`.
- `typeOnly` → refused, nine that hold a function: `sameFields`, `sameObligations`, `toJson`, `decodePolicyUnknown`, `toJsonValue`, `decodeReply`, `isSecurityLabel`, `encodeWire`, `decodeWire`.
- The census was made on f87f1b8e3. The end-to-end figures and the two texts with them were made by the gate of place 1 on 960a8b101. The census of the generality corpus was made again on f87f1b8e3 and did not move; the Lean scenarios were green in the gate.

### 2027-01-01T04:55Z · obj-O6 · repair after the gate: one request for each constant, and the panic sweep
- **The count of `scale-sweep` is that of main again.** `isSchemaWiring` asked the checker for the type of every constant: 1,120,113 requests for 20,000 interfaces with a constant each, against 1,100,113 on main. It asks only where the initializer, as written, is a call, a name, a member, a conditional, or one of these in parentheses or under a type assertion. Measured with T-P6-801 in: 1,100,113 to 280,009. The bound stays.
- The verdicts are the same: 26 constants of a probe, literals asserted to be a schema among them. Looking through the assertion would have changed those.
- **`lower-panic-fixtures`:** the new fixture `panic-schema-wiring` reaches each question of the rule, those of T-P6-801 too. Each constant that holds a schema stands beside one whose making runs code. No entry in `UNREACHED`.
- **A function of Effect by a name of the file,** in `predicate-uses.ts`: `mapped(e, () => isA)` had an assumption that `Effect.map(e, () => isA)` has not. Both have none now. The entries that `Effect.map` has stay under the other name; rows in `type-predicates-named.test.ts`.
- **The five silent forms of `Struct.get` above are closed by T-P6-801,** which lands in the same round: the spec no longer names them. The gap of the import cycle stays, for T-P6-802.
- **One more gap is SILENT until T-P6-802** (found by a4acaf9379d5cf3d7, in EL-COMP-011 §6): `Schema.toTaggedUnion` runs the function of a `suspend` that is a member of the union while the module loads. With `B` below it, `S.Union([S.TaggedStruct("A", {}), S.suspend(() => B)]).pipe(S.toTaggedUnion("_tag"))` fails to load in Node and has no code.

### 2027-01-01T04:58Z · obj-O1 (reviewer) · review → done (58a7861ff)
- **Accepted.** I read the source up to 1199b4915; `effect-types.ts`, `call.ts` and `predicate-uses.ts` are the same in 58a7861ff. What else differs under `src` between the two is of T-P6-346, T-P6-347 and T-P6-325, which have reviewers of their own.
- **Known to be SILENT at this merge, and in part worse than before it** (decision of the coordinator; T-P6-802 closes them): an import cycle among schema constants, a schema that Effect refuses to make, and `toTaggedUnion` with a `suspend` as a member. In each Node fails to load the module. Before, these had a code with `import * as S from "effect/Schema"`, and mostly none with the name `Schema`. Not silent, but with a code less: a getter or an iterator that the declared type hides; the object that holds it keeps its code.
- **I had accepted three of these limits first without a comparison with the tree before the task.** The comparison came later, each with its smallest program in Node and in both trees; the programs are in T-P6-802.
- **No program that we hold was found to use them.** qadi a3ac039a has no import cycle in 588 files, and its 31 source files that import `Schema` load in Node. This repository has 13 cycles, none with a file that imports from `effect`. For the other limits its fixtures were searched by text only.
- **qadi.** In the census and in the end-to-end figures the same 15 declarations move, 6 to `typeOnly` and 9 to refused: 503 → 506 and 509 → 512. I compared both files field by field.
- **Whole suites: run by landing place 1 in its gate on 58a7861ff, not by me.** 32 checks, all green: front 23,148 tests in 393 files (4 files reused), translate 5,856, cli 3,054, drt 1,114 and 1 skipped, tsir 2,711; recordings, goldens, the generality census, qadi end to end and outcomes; lower-panic 154, -queries 42, -classes 118, -fixtures 327, panic-survivors 47, scale-sweep 32.
- **Not run:** `pnpm check`; its box is ticked as deferred to the sentinel (PROTOCOL §9.2). The box of the census rests on the gate and on my comparison.
