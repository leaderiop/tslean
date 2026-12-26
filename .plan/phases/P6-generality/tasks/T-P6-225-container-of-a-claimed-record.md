---
id: T-P6-225
title: "A list, an object or a function made of a record that a type predicate adds a field to is refused where nothing reads the field"
phase: P6
lane: translate
status: done
owner: wf186-impl-T-P6-225
claimed_at: 2026-12-25T22:36:43Z
size: M
priority: normal
depends_on: [T-P6-223]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/translate/src/effect.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/test/container-of-a-claimed-record.test.ts"
  - "packages/translate/test/fixtures/container-of-a-claimed-record/**"
  - "packages/translate/test/fixtures/field-added-by-predicate/**"
  - "packages/translate/test/field-added-by-predicate.test.ts"
  - "packages/translate/test/array-claimed-nils.test.ts"
  - "packages/translate/test/fixtures/array-claimed-nils/input.ts"
  - "packages/translate/test/fixtures/array-claimed-nils/refused.ts"
  - "fixtures/README.md"
  - "packages/translate/test/emission-throw-sweep.test.ts"
  - "packages/translate/test/layout-problems.test.ts"
  - "tests/t-p5-08-adapter-boundary.test.ts"
  - "spec/behaviors/007-p5-library-adapters.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-405
---

# T-P6-225 — container of a claimed record

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf178-impl-T-P6-223, from its probes. A located refusal, never a wrong value.

## Goal
A list, an object, a function or a call that holds a record claimed to have more fields is emitted when the program uses only the fields the record is stored with.

## Why
```ts
interface B { readonly v: number | undefined }
interface Extra { readonly v: number | undefined; readonly z: number }
const isExtra = (b: B): b is Extra => b.v !== 5
function list(b: B): number { if (isExtra(b)) { const xs = [b]; return xs.length } return 0 }
function mapped(xs: readonly B[]): readonly (B | null)[] { return xs.map((x) => (isExtra(x) ? x : null)) }
function closure(b: B): number { if (isExtra(b)) { const f = () => b; return f().v ?? 0 } return 0 }
```

T-P6-223 gives a name, a conditional and an assignment the record the value is stored as (`expr.ts#heldRecord`, `namedType`). An element of an array literal, a field of an object literal and the result of a function land at the claimed type instead, so the three functions are refused `TSL-E500`. Before T-P6-223 these three were emitted (Lean infers `List B` and `B → B`), while the same shapes with a read of the field, or a landing at a written type, were rejected by Lean with their whole module.

## Read first
- `packages/translate/src/expr.ts`: `heldRecord`, `checkHeldRecord`, `heldAs`, `storedType`; the handoff log of T-P6-223

## Instructions
1. Red first: the three functions above, an object literal with no written type, a tuple, a nested list, a `filter` or a `find` after the `map`.
2. Extend the type the value is held at to these forms as one function of the expression (the elements of a literal, the result of a lambda, the element a callback returns), and read `xs[0]`, `o.f` and `f()` from it. Do not add a case per consumer.
3. A use of the added field through any of them stays refused where it is made.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/container-of-a-claimed-record.test.ts packages/translate/test/field-added-by-predicate.test.ts` → exit 0, the first red before the change, each function run in Node and in real Lean
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- A claim that changes the type of a field the record has (T-P6-197).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T23:15Z · wf183-impl-T-P6-225 · in-progress → review
- Did:
  - New `packages/translate/src/held-types.ts`, one pass over the program before it is indexed (`translation.ts`). It gives each list, tuple, object, function, conditional and library call the type of what it holds (`[b]` is a `B[]`, `() => b` a `() => B`), and each read of one (`xs[0]`, `o.f`, `f()`, a loop variable, a callback parameter) what it reads. One function of the expression decides (`Holder.expr`). A program without such a claim is returned as it is.
  - `expr.ts`: a value that lands where an added field is declared is refused from the type it was claimed at (`claimedType`, `lackedField`), at any depth; a `_tag` test of a record without the field is refused.
  - One owner for the rules both files need: `present`, `namesOf`, `keepsFields`, `valueBranches` and `lackedField` live in `held-types.ts`, and `expr.ts` asks them (its own copies, and its loop over the fields of a landing, are deleted). What stays apart: the pass compares TSIR types, `expr.ts` Lean types, because the Lean names do not exist before the program is indexed.
  - A claim that adds a field and also changes the type of another (`{ v: number; z: number }` of `{ v: number | undefined }`) holds the record claimed without the added field, checked where the value lands as T-P6-197 does. The draft refused every use of such a value but a direct read of its field. A recursive record with a changed field stays refused, as in T-P6-197.
- Reconciled: T-P6-244 (`hasProperty`) needed no change. T-P6-216 was tried in a temporary merge: the container tests pass there, with four more functions that read `p?.[0]` and `p?.length` of an optional tuple holding a claimed record, and two that read the added field and are refused. They cannot be in this branch before that task merges.
- Acceptance:
  - `npx vitest run packages/translate/test/container-of-a-claimed-record.test.ts packages/translate/test/field-added-by-predicate.test.ts` → exit 0 (part of the affected run below); every function runs in Node and in real Lean, except `placed`, `fromArguments` and `lastOf`, which call an external and are only elaborated. Red before: with the `expr.ts` and `translation.ts` of `main` the 3 tests of the first file fail, and 90 of the 112 functions and constants of `input.ts` are refused
  - `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `pnpm check`: deferred to the sentinel (§9.2)
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-225` (15 paths), `gen-tsir-goldens --check`, `gen-loop-examples --check`, `drt-mutation.mjs --check-fresh`, `tsl-census.mjs --corpus generality --check` → exit 0; the 17 static steps of §9.2 with `TSL_PARTIAL_OK=1` → exit 0; the source guards → 14 files, 267 passed; `verify.test.ts -t "exits 0, writes a schema-valid report"` → passed
- Tests the diff affects: 211 files of `packages/translate/test` by name, on the tree rebased onto 3aa718481 → exit 0, 2889 passed. The package suite is the reviewer's.
- Probes: about 130 throwaway functions against Node in Lean (late `let`, loops, `push`, `concat`, `toSorted`, `flat`, spreads, branches, reassigned functions, defaults, annotated containers, functions passed to functions, false claims of a tag): no emitted function disagrees with Node, except the one filed below.
- Mutations: 53 hand-applied, 51 killed by the three test files `container-of-a-claimed-record`, `field-added-by-predicate` and `array-claimed-nils`. Killed: the claim (lacks, tagged union, changed field, inner field, recursion, kinds, tag), the declared record (variant, tag, smaller of two), the reads (direct, map, constant, loop, `yield*`), joined branches and `&&`, tuples and lists, merges (clash, order, optional source, pinned), callbacks (parameters, result, kept elements, no receiver, Effect rows), landings (`lackedField` in a library type, a union of kinds and an inner field; both callers in `expr.ts`), the `_tag` test, the outcomes of added declarations. The 2 survivors were code with no effect (a rest mark and a library case in `sameType`) and are deleted.
- Tests moved: seven functions of `field-added-by-predicate/refused.ts` are emitted now; five of them stay as rows, or have their form in the new fixture (`intoList`, `spread`, `mixed`, `succeedShared`, `succeedMember`), and `intoField` and `kaBranch` have theirs as `object` and `kindsReturned`. `widerRecord` of `array-claimed-nils` is emitted and has Node-vs-Lean rows (`wideNamed`, `wideGiven`), a false claim included.
- hub `packages/translate/src/expr.ts`: clean with T-P6-216 (`git merge-tree`: the only conflict is the append-only `fixtures/README.md`)
- Baseline-only: no full check (§9.2). Regenerated artifacts: unchanged. Flakes: none.
- Deviations:
  1. `touches` amended on `main`: +held-types.ts, +translation.ts, -stmt.ts at the claim, then the three files of `array-claimed-nils`.
  2. The changed field is beyond the letter of *Out of scope*: that line is about a claim T-P6-197 answers; a claim that does both was answered by neither task.
  3. Code moved out of `expr.ts` to one owner: five private helpers, no import graph change besides the new module. The package suite was left to the reviewer, as the wave prompt says.
- Open:
  - T-P6-255 (filed): a claimed rest parameter is called with one list. Silent, and older than this task.
  - T-P6-241 (already filed): an external whose result type no argument fixes (`Object.values`).
  - For the reviewer of T-P6-216: merged with `main` at cf2ff3ea0 (T-P6-246), its test "by its type: through aliases…" throws in `scoped-names.ts#factsUnderEmissionNames`, because its hand-built function has no `ownership`. This task plays no part in it.
- Next: the reviewer runs the pre-merge gate of §9.2.

### 2026-12-25T23:29Z · wf183-rev-T-P6-225 · review → in-progress (changes requested)
- Verdict: changes requested. Two defects in the code; both forms are refused (`TSL-E500`) with the `expr.ts` and `translation.ts` of `main`, so both are new here. Reviewed at 487df7cfe, not rebased, no pre-merge gate run.
- Setup of the examples: `interface Opt { readonly v: number | undefined; readonly z?: number }`, `const optZ = (x: Opt): number => x.z ?? 0`, `isExtra` of the fixture.
- [ ] **F1, a silent wrong value: a callback of a library call that declares its own parameter is no landing.** `[b].map((x: Opt) => x.z ?? 0)` under `isExtra(b)` is emitted; for `{ v: 2, z: 7 }` (a row of `RECORDS`) Node gives `[7]` and Lean `[0]`: the element `B` is converted to `Opt` with an absent `z`. `lackedField` is asked at every other landing, not at this one. The same through: a named function (`.map(optZ)`, also by a local name), `filter`, `some`, `reduce`, `toSorted`; the element itself claimed (`xs.filter(isExtra).map(optZ)`, `xs.every(isExtra) ? xs.map(optZ) : …`); a claim by `isOptional`, or one that also changes `v`; what the parameter holds (`readonly Opt[]`, `{ readonly e: Opt }`, destructured too, `() => Opt`, `Opt | undefined`, `boolean | Opt`); the result of an earlier callback. And through the Effect rows: `Effect.map(Effect.succeed(b), (x: Opt) => x.z ?? 0)`, `Effect.flatMap`. Give the parameter of a callback the check of a landing, from the type the elements were claimed at, once for every row that hands elements to a callback (accumulator included), not per method. Each form above becomes a row of `refused.ts`, and a parameter that asks for no added field (`(x: { readonly v: number | undefined }) => x.v ?? 1`) a row of `input.ts`.
- [ ] **F2, Lean that does not elaborate, so the whole module is lost: the callback of `Effect.map` whose body is a conditional on a predicate.** `Effect.map(Effect.succeed(b), (x) => (isExtra(x) ? x : null))` alone, under a second `Effect.map`, under `yield*`, and with `() => (isExtra(b) ? b : null)`: the body is annotated `EffM … (Option Record_Extra)` and holds `some x` with `x : Record_B`. `Holder.#joined` keeps the recorded type on a conditional whose branches are all reads, and `effect.ts` (`const B = body.type`, the callback of an effectful body) prints that type. The result of the callback must be the type it is held at there too. `effect.ts` is not in `touches`: amend on `main` first if the fix is there (T-P6-240, which held it, is done).
- [ ] Mutants of `held-types.ts` that survive the three test files; add the row, or say why none is reachable:
  - the `map` line of `lackedField` deleted (a claimed `Map` given to a `ReadonlyMap<string, Opt>`: the refusal changes from the field to `TSL-E512`);
  - the `Held2` loop of `#declare` (condition `false`): two records of one literal type that hold different records throw `declared twice`. Row that kills it: `const o = { e: b }; const p = { e: l }; return (o.e.v ?? 1) + p.e.n` with `b: B` and `l: Longer` both claimed `Longest`;
  - `now.some` for an optional field in `#heldRecord` (to `now`); the `lit` type of the tag in `#declareRecord` (to `str`); `env.set` of a `let` (to `init.held`); the two `inner.delete` of `forOf` and `catch`.
- To note, older than this task (it fails on `main` too): `Effect.map(Effect.succeed(l), (x: { readonly v: number | undefined }) => x.v ?? 0)` with a wider record `l` does not elaborate, with no claim at all. F1 on the Effect rows needs only the refusal; file the missing conversion unless the fix of F1 gives it.
- Verified: `npx vitest run` of `container-of-a-claimed-record`, `field-added-by-predicate` and `array-claimed-nils` → exit 0, 12 passed; `gen-corpus-lean.mjs --check` → exit 0, 158 byte-identical; `check-plan.mjs --touches-diff T-P6-225` → exit 0, 16 paths; `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs` → green; tracker diff empty. Deviations 1 to 4 accepted.
- Reviewer mutations: 13, 6 killed (the `fn` line of `lackedField`, the kinds of `#adds`, an index of a map as a place, the left of `&&` as held, no receiver as held, an optional field of a later spread), 7 survived (above).
- Probes: about 170 throwaway functions, on this branch and with the two files of `main`, against Node in Lean. Beside F1 and F2 no emitted function gives another value; false claims of a changed field fail rather than give a value; tags stay refused in every callback form.

### 2026-12-25T23:59Z · wf183-impl-T-P6-225 · in-progress → review (F1, F2, F3)
- Did, on the branch rebased onto `main` (with T-P6-216 and T-P6-240):
  - **F1**: `held-types.ts#lackedByCallback`, one check for every library call. The types of the values a library hands to its callback come from the catalogue (`flow-facts.ts#parameterTypes`: element, key, receiver, accumulator), from the first argument where there is no receiver (`Array.from(xs, f)`), and from the success or the failure channel of an Effect row. Each is asked `lackedField` against the parameter the callback declares, from the type claimed (the call as recorded) to the type held. `emitExpr` refuses the call. No method is named. A callback written in place, a named one, a local one, a cast one and a rest list are one case, as only the type of the argument is read.
  - **F2**: `effect.ts#callback` prints the result type of the callback, not the type its body is read at. That is the root cause, and it needs no claim: `Effect.map(e, (x): number | undefined => f(x.v ?? 1))` lost its module the same way, and the `flatMap` form was refused. Both are emitted now.
  - **F3**, each survivor: `lackedField` of a map → `mapLanding`, `takesInMap`; `Held2` → `objectsOfTwo` (the field is `q`, as `{ e: B }` is already declared in this fixture); the `lit` tag → `changedTagLanding`; `env.set` of a `let` → `listOfKinds`. Three were code with no effect and are deleted: `now.some` (`fieldValueType` gives one type for both spellings of an optional field; `changedOptional` and `changedAbsent` run that path), and the two `inner.delete` (the front end gives each local of a function its own id, `l:c`, `l:c#2`, so a binding never shadows an entry).
- Rows: 38 in `refused.ts` (every form of F1, `yield*` excepted as it is the same call), 23 in `input.ts` (callbacks that ask for no added field, or are given values that have it, a failure, the Effect results, F3). Computations are run on both sides.
- Moved: `mappedNamed` and `kaFilter` of `field-added-by-predicate/refused.ts` stay refused, and now name the missing field.
- Acceptance and tests, each exit 0:
  - `npx vitest run packages/translate/test/{container-of-a-claimed-record,field-added-by-predicate}.test.ts` (part of the next run)
  - 125 test files the diff affects (translate tests with an Effect, a predicate, a callback or a claim, and the source guards): 1790 passed
  - `gen-corpus-lean --check` (158 byte-identical), `gen-tsir-goldens --check` (53), `gen-loop-examples --check`, `drt-mutation --check-fresh`
  - `pnpm check`: deferred to the sentinel (§9.2)
- Cheap gates, each exit 0: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-225` (17 paths), the 17 static steps of §9.2 (`TSL_PARTIAL_OK=1 run-check.mjs --step …`), `tsl-census.mjs --corpus generality --check`, `verify.test.ts -t "exits 0, writes a schema-valid report"`. After the last rebase (T-P6-224 merged) run again: typecheck, hygiene, the three generators, five of the static steps, and five translate files (the three of this task, `port-operation-argument`, `reads-of-an-absent-tuple`): 21 passed.
- Mutations: 20 hand-applied to the three source files, against the three test files: 17 killed. Killed: the refusal in `emitExpr`; no check in the pass; no first argument; no argument source; an entry of a map; each channel of an Effect row; only the first parameter; the held type in place of the claim; the claim in place of the parameter; the rest list; the result type of `map` and of `flatMap`; the four F3 mutants. Survived:
  1. the receiver's type taken through `present`: no effect, as the catalogue follows the option and the front end writes no alias; deleted;
  2. `embedTerm` from `body.type` in place of the result type: it embeds the channels a second time, and the inner embedding is then typed by the outer one, so the value is the same;
  3. an optional field made required with its option type: the same Lean type.
- Probes: about 130 throwaway functions against Node in Lean (all the forms above, `Set`, `flat`, `Object.values` and `entries`, `reduceRight`, tuples, iterators, false tags). No emitted function disagrees with Node.
- Filed: T-P6-258, the older defect of the note (the parameter an Effect callback declares is not converted; it also happens with `number` given to `number | undefined`, in `flatMap` and in `catch`).
- hub `packages/translate/src/expr.ts`: clean with T-P6-232 (`git merge-tree` against its branch, exit 0)
- Deviations: `touches` +effect.ts, amended on `main` before the edit. An annotated `let x: boolean | Extra = b` stays refused although nothing reads `z`: a declared type is kept, as the task's design says.
- Baseline-only: no full check (§9.2). Regenerated artifacts: unchanged. Flakes: none.
- Next: the reviewer runs the pre-merge gate of §9.2.

### 2026-12-26T00:14Z · wf183-rev-T-P6-225 · review → in-progress (changes requested)
- Verdict: changes requested. One defect in the code, a part of F1 that is still open. F2 and F3 are closed. Reviewed at 590933a13, not rebased, no pre-merge gate run.
- [ ] **F4, `#handed` gives no type for a source that is neither a list, a set nor a map, and an unknown type is taken as "asks for nothing".** With `optZ` and `Opt` of `refused.ts`, each of these is emitted under `isExtra(b)`; the `expr.ts`, `effect.ts` and `translation.ts` of `main` refuse the first four (`TSL-E500`, the field `.z`; the others were not run there), and the branch refuses the same call on the list `[b, b]` (`takesFrom`):
  - `Array.from([b, b] as const, optZ)`: a tuple;
  - `Array.from({ length: 1, 0: b }, optZ)`: an array-like object;
  - `Map.groupBy([b, b] as const, optZ).size` (with `lib` es2024 or later);
  - `Array.from([b, b] as const, (x) => x.v ?? 1)` is emitted too, and rightly: `main` refused it, so it is a row for `input.ts`;
  - `Array.from([b, d] as const, optZ)` with `d: Extra`, `Array.from([b, 1] as const, (x: Opt | number) => …)`, a tuple claimed by a predicate (`y is readonly [Extra, Extra]`), one that may be absent (`isExtra(b) ? ([b, b] as const) : undefined`, narrowed), and one an outer callback is given (`[[b, b] as const].map((x) => Array.from(x, optZ)[0] ?? 0)`).

  Node gives another result for `{ v: 2 }` and for `{ v: 2, z: 7 }` (0 and 7), and both are one value in the model. The external is opaque, so no false value is computed, but no model of it gives Node's result: this is what `takesFrom` is refused for. The cause is `iterated`, which answers `undefined` for a tuple and a record, and `#lackedByCallback`, which passes over an `undefined`. Give every member of a tuple, and every element of an array-like object, the check against the parameter. And make the default safe: where the source is held at another type than it was claimed at and what it hands over is not known, the call is refused if its callback declares a field that only the claim gives, or refused outright. A receiver whose element the catalogue does not type falls through at the same place (a tuple with members of different types): it is refused today only because a tuple receiver has no emission.
- [ ] A row for a mutant that survives the three test files: `places` of `lackedField` cut to its first record. The landing is a union whose variant with the field is not the first: `[{ _tag: "X" as const, e: b }].map((w: { readonly _tag: "Y"; readonly n: number } | { readonly _tag: "X"; readonly e: Opt }) => (w._tag === "X" ? w.e.z ?? 0 : 1))`. It is refused now, and emitted with the mutant.
- Reviewer mutations: 23, 17 killed. The 6 survivors: the one above; `set` in `iterated` (no source reaches it: the front end refuses a set of records, `TSL-E304`); `Tag` in the test of the failure channel (`Effect.catchTag` that narrows the error has no emission in v0; the row is still right to keep); `present` around the source and around the type of the callback, and the short cut `typed === expr` (no reachable input found that tells them apart).
- Probes: about 220 throwaway functions against Node in Lean: callbacks in every position (named, local, cast, returned by a function, second and rest parameters, receiver, accumulator, start value), landings after a call, unions of kinds, recursive records, changed fields, constants, Effect rows with a declared result, `gen`, nested rows. Beside F4 every use of a field that is not there is refused, and no emitted function that calls no opaque external gives another value than Node.
- To note, not for this task: `Effect.map(Effect.succeed(b), (x: { readonly v: number | undefined; readonly w?: number }) => …)` does not elaborate; it is T-P6-258.
- Verified, each exit 0: `npx vitest run` of `container-of-a-claimed-record`, `field-added-by-predicate` and `array-claimed-nils` (12 passed); `gen-corpus-lean.mjs --check` (158 byte-identical); `check-front-hygiene.mjs`; `check-plan.mjs`; `check-plan.mjs --touches-diff T-P6-225` (17 paths); `pnpm typecheck:packages`. Tracker diff empty. The deviations are accepted.

### 2026-12-26T01:08Z · wf183-impl-T-P6-225 · in-progress → review (F4)
- Did, on the branch rebased onto `main` at 2a638a6b5 (with T-P6-206, T-P6-242 and T-P6-253; `fixtures/README.md`, append-only, conflicted: both sides kept, and one row of this task):
  - **F4**: `held-types.ts#elementsOf`, one function for what a reader of the elements of a value is given, each member as claimed and as held: the element of a list, the entry of a map, each member of a tuple, each index field of an array-like object. `#handed` gives them to each parameter the catalogue says takes an element, and each lands at the type the callback declares.
  - **The default is safe**: `#handed` answers `undefined` where what is handed is not known (a source with no known elements, a tuple receiver with members of different types, a row with no fact of the callback). The callback is then taken to need all that is claimed, and the call is refused. A function that is only stored (`fs.concat(g)`, `Array.of(f, g)`) is handed nothing.
  - **The same cause one level down**, in `lackedField`: a tuple that lands in a list, and a record that lands in an object read by key, were passed over. So `Array.from([[b, b] as const], (p: readonly Opt[]) => …)`, the same through `Effect.map`, and `Effect.map(Effect.succeed({ k: b }), (r: Readonly<Record<string, Opt>>) => …)` were emitted. They are refused; the landings that were refused for want of a conversion (`TSL-E512`) name the field now.
  - **An index field that only the claim gives** (`o is { length: number; 0: Extra }` of a `{ length: number }`): `Array.from(o)` and `Array.from(o, (x) => …)` read a field the value does not have; refused at `.0`. `Array.from(o, () => 1)` is emitted.
- Rows: 21 in `refused.ts` (each form of the finding, and those above), 12 in `input.ts` (`fromTuple` is the row asked for; all 12 call an external, so they are elaborated and not run), and one TSIR test for a source with no known elements (the front-end refuses an iterator, `TSL-E102`). `takesInSecondMember` is the row for the cut of `places`. Its first tag is `W`, not `Y`: with `Y` the mutant survives in this fixture, where the landing has the shape of the union `WO`, declared with `X` first. The fixture's `target` is es2024, for `Map.groupBy`.
- Tests, each exit 0:
  - `npx vitest run packages/translate/test/{container-of-a-claimed-record,field-added-by-predicate,array-claimed-nils}.test.ts` → 13 passed, on the final tree
  - 131 test files the diff affects (translate tests with an Effect, a predicate, a callback or a claim, the source guards, `tests/vitest-projects.test.ts`), through `heavy.mjs --kind suite`, before the last rebase (which brought T-P6-206, no `packages/translate/src` file of this task) → 2171 passed
  - `gen-corpus-lean --check` (158 byte-identical), `gen-tsir-goldens --check`, `gen-loop-examples --check`, `drt-mutation --check-fresh`, on the final tree
  - `tsl-census.mjs --corpus generality --check` and `verify.test.ts -t "exits 0, writes a schema-valid report"`, before the last rebase
  - `pnpm check`: deferred to the sentinel (§9.2)
- Cheap gates, each exit 0: `pnpm typecheck:packages` and `check-front-hygiene.mjs` on the final tree; `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-225` (17 paths) and the 17 static steps of §9.2.
- Mutations: 25 hand-applied, against the three test files, 24 killed. Killed: `places` cut to its first record; a list landing for lists only; a map landing for maps only, and for no map; a lacked member passed over; the first member only; no members of a tuple; no index fields; every field as an index field; the failure channel; a stored function as unknown, and in a rest position; nothing handed where the catalogue does not type a receiver; the index parameter given the elements; no elements to the callback; unknown elements as none; unknown accepted; a callback of no parameter checked; no rest parameter; no read without a callback; that read with a callback; the recursion guard; the callback counted among what is handed; the refusal in `emitExpr`. The survivor, the source taken through `present`, has no reachable effect (without it an option would be unknown, so refused) and is deleted.
- Probes: about 105 throwaway functions (tuples and array-like objects in every position, nested, absent, changed fields, rest and `function` callbacks, landings, Effect rows, iterators, `call`/`apply`/`bind`). Every use of a field that is not there is refused.
- Seen, with no claim either, so older than this task: `Array.from({ length: 2, 0: b }).length` does not elaborate (T-P6-241, an external whose result type no argument fixes); `Effect.map(Effect.succeed({ k: b }), (r: Readonly<Record<string, B>>) => …)` and the same with a tuple do not elaborate (T-P6-258).
- hub `packages/translate/src/expr.ts`: clean with T-P6-234 (`git merge-tree`: the only conflict is the append-only `fixtures/README.md`)
- Baseline-only: no full check (§9.2). Regenerated artifacts: unchanged. Flakes: none. Deviations: none.
- Next: the reviewer runs the pre-merge gate of §9.2.

### 2026-12-26T01:40Z · wf183-rev-T-P6-225 · review → in-progress (changes requested)
- Verdict: changes requested. F4 is closed and the rule is right on every probe. The pre-merge gate is red on the rebased tree: three tests fail because of `held-types.ts`, and pass on `main` at 910327bee. The branch is rebased onto its parent 6f302c00d (the difference is plan files only); no code of `src/` was changed by the reviewer.
- [x] **F5, the core reaches Effect outside the closed list** (BEH-EL-025 requirement 3, INV-EL-021). `held-types.ts#libraryCall` tests `expr.model.startsWith("pkg:effect/Effect#")`, and `#handed` picks the failure channel by the name `#catch(Tag)`. Red: `npx vitest run tests/t-p5-08-adapter-boundary.test.ts`, "only the closed list of core seams reaches Effect". What an Effect row hands to its callback is knowledge of the adapter: let `packages/translate/src/effect.ts` own it (is this call one of its rows, and which channel does the callback take), and let the pass ask. The pass is then still a seam, as it imports the adapter, so it is a reviewed change: add it with its reason to `EFFECT_SEAMS`, and to the same list in BEH-EL-025, INV-EL-021 and the row of `spec/traceability.md` §1, with a CCR. The test that lists the importers of `effect.ts` changes too. Amend `touches` and `ccr` on `main` first. Do not hide the id behind another module to pass the scan.
- [x] **F6, a node kind the schema does not have is no longer an internal error that names it** (D-05 Decision 1). `Holder.expr` has no answer for an unknown kind and returns `undefined`, so the caller throws `Cannot read properties of undefined (reading 'expr')`. Red: `npx vitest run packages/translate/test/emission-throw-sweep.test.ts`, "refusal.ts assertNever". End `Holder.expr` with `assertNever(expr, "TSIR expression")`. `#stmt` has the same gap (`"TSIR statement"`), and `mapped` would drop the statement into `undefined` there: close it too, and give it a test.
- [x] **F7, a constant with no `value`.** Red: `npx vitest run packages/translate/test/layout-problems.test.ts`, "refuses a module that defines a name the codecs define, and names it" (`reading 'type'`). The module is built by hand and its constant has only an id and a name, which the schema does not allow, so the fault is in the fixture: give it a value (`touches` +layout-problems.test.ts), or run the pass after the layout is checked. Do not make the pass tolerate a missing node.
- Before the next handoff, run the three files above and, as code moves to a new owner (§7 exception (c)), the whole suite of `packages/translate`: `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate`.
- Added by the reviewer (tests only), each killing mutants that survived: `takesFromEleventh` (an index of two digits: the pattern of an index field cut to `0`, or to one digit) and `takesSortGiven` (a comparator that may be absent: `present` around the type of the callback). Both are in `refused.ts`.
- Reviewer mutations: 27 against the three test files, 22 killed at first. Of the 5 survivors the two rows above kill 3. The other 2 have no reachable effect: a call with no fact of the callback taken as "hands nothing" (the front-end refuses the calls found, `JSON.stringify` with a replacer, `includes` and `indexOf` of a function), and the read of elements asked of a call with a receiver (its first argument is then the absent callback).
- Probes: about 105 throwaway functions against Node in Lean. Tuples and array-like objects in `Array.from`, `groupBy`, spreads, destructuring, `flat`, landings in a list, a tuple and a keyed object, nested, recursive, optional and changed claims, stored functions. Every use of a field that is not there is refused; no emitted function gives another value than Node.
- Filed: T-P6-270, older than this task: `const fs = [f]; fs.push(f)` does not elaborate, with no claim either.
- Verified on the rebased tree, each exit 0: the three test files of the task (13 passed before the rebase; the task's own file again with the two rows, 4 passed), `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-225`, `gen-corpus-lean --check`, `gen-tsir-goldens --check`, `gen-loop-examples --check`, `drt-mutation --check-fresh`, `tsl-census --corpus generality --check`, check-steps 53 and 75, the source guards, `verify.test.ts -t "exits 0, writes a schema-valid report"`. The 17 static steps of §9.2 → exit 3, their pass. Red: the eight named files (1 failed, 311 passed) and the suite of `packages/translate` (2 failed, 4258 passed).
- Baseline-only: no, F5 to F7. The deviations are accepted.

### 2026-12-26T05:02Z · wf186-impl-T-P6-225 · in-progress → review (F5, F6, F7)
- Taken over from wf183-impl-T-P6-225 by the plan commit 25f579eb6 (owner, `ccr: CCR-EL-405`, `touches` + the seven files of F5 to F7). The branch is rebased onto it; `fixtures/README.md` conflicted (append-only: both sides kept, one row of this task), and no `src` file changed in the rebase.
- Did:
  - [x] **F5**: `packages/translate/src/effect.ts` owns what the pass had spelled itself: `effectRowOf` (is this call a row of `Effect`), `handedByRow` (the value it hands to its callback, from one table of rows: `map` and `flatMap` the success, `catch` and `catchTag` the failure) and `channelsIn` (the channels of a computation, which `effectChannels` now asks too). `held-types.ts` spells no Effect id, no channel index and no row name. The type of a `yield*` was read by the position of the channel as well: it asks `channelsIn`. A row the table does not have hands on what is not known, so its callback is taken to need all that is claimed.
  - The pass is a seam: `EFFECT_SEAMS` and the importers of `effect.ts` in `tests/t-p5-08-adapter-boundary.test.ts`, BEH-EL-025, INV-EL-021 and the row of `spec/traceability.md` §1 list it (twenty-two seams), with CCR-EL-405.
  - [x] **F6**: `Holder.expr` and `#stmt` end with `assertNever`. Two neighbours had the same gap and are closed: `#place` took an unknown place for an index, `#sources` an unknown source of a literal for a condition. The test covers the four, nested nodes too, and asks the pass itself for the first two, as a later stage names such a node as well and would hide the gap.
  - [x] **F7**: the constant of `layout-problems.test.ts` has every field of the schema (`exported`, `type`, `value`, `span`). The pass tolerates no missing node.
- Tests, each exit 0:
  - `npx vitest run tests/t-p5-08-adapter-boundary.test.ts packages/translate/test/emission-throw-sweep.test.ts packages/translate/test/layout-problems.test.ts` → 31 passed
  - `npx vitest run packages/translate/test/{container-of-a-claimed-record,field-added-by-predicate,array-claimed-nils}.test.ts` → passed; the first again on the final tree, 5 passed
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → `RECORDED … exit 0, 4265 passed (4265), files 311 passed (311); record 8e38724af51071fa`. After it only one word of a comment in `container-of-a-claimed-record.test.ts` changed, so the record is not reused.
  - source guards (`tests/*guard*.test.ts packages/*/test/*guard*.test.ts`) → 267 passed; `verify.test.ts -t "exits 0, writes a schema-valid report"` → passed
  - `pnpm check`: deferred to the sentinel (§9.2)
- Cheap gates, each exit 0: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-225`, `check-registries`, `check-links`, `check-ccr`, `gen-corpus-lean --check`, `gen-tsir-goldens --check`, `gen-loop-examples --check`, `drt-mutation --check-fresh`, `tsl-census --corpus generality --check`, the 17 static steps of §9.2.
- Mutations: 18 hand-applied, 18 killed.
  - By `refused.ts` and `input.ts`: the other channel for `map`, `flatMap`, `catch`; each of the three rows deleted; no call is a row; a port read is a row; the type of a `yield*` unknown, or its failure; the held type for the claim.
  - By the new TSIR test of `container-of-a-claimed-record.test.ts`: the other channel for `catchTag`; its row deleted; an unknown row hands on nothing.
  - By `emission-throw-sweep.test.ts`: each of the four `assertNever`. The five that survived the first run (`catchTag` twice, the unknown row, the expression and the statement) are what these two tests were written for.
- hub `packages/translate/src/expr.ts`: clean with T-P6-234 (`git merge-tree`: the only conflict is the append-only `fixtures/README.md`)
- Baseline-only: no full check (§9.2). Regenerated artifacts: unchanged. Flakes: none. Deviations: none.
- Next: the reviewer runs the pre-merge gate of §9.2.

### 2026-12-26T05:32Z · wf186-rev-T-P6-225 · review → done (approved)
- Verdict: approved. F5, F6 and F7 are closed at their cause: `effect.ts` owns the rows, the channels and what a row hands on, and the pass spells none of them; the four dispatches of the pass end with `assertNever`; the fixture's constant has what the schema asks for. Tracker diff empty; no path outside `touches`; no deviation claimed.
- Rebased onto `main` at 7b669b613 (with T-P6-215). Only `fixtures/README.md`, append-only, conflicted: both sides kept, one row of this task. The later commits of `main` are plan files only, so nothing was run again after the last rebase. R4: the three generators' `--check` → no change.
- Added by the reviewer (rows only): nine functions of `input.ts`, a claimed container in each part of a statement (`inCase`, `inDefault`, `inScrutinee`, `inTry`, `inHandler`, `inFinally`, `inWhile`, `inUpdate`, `inThrow`), each compared with Node in Lean. They kill the two reachable mutants that survived (the body of a `case` not visited, the handler of a `try` not visited), and eight more of the same kind.
- Reviewer mutations: 17, then 10 with the new rows. All killed but four:
  - `effectRowOf` without its test of `libCall`: the front-end lowers a row to nothing else;
  - `channelsIn` without the alias, or without the test of the model: both lines are older than this task (`effectChannels`), and no input found reaches them through the pass;
  - the index of an assigned place not visited: the front-end refused each such assignment tried (`TSL-E314`).
- Probes: 47 throwaway functions against Node in Lean, 34 over Effect rows (named and constant callbacks, a computation in a constant, nested `map`, `flatMap`, `gen`, `all`, a failure, a declared result, `yield*` into each landing) or places, 13 over statements. Every use of a field that is not there is refused, and no emitted function gives another value than Node.
- Pre-merge gate on the rebased tree, each exit 0:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → `RECORDED … exit 0, 4269 passed (4269), files 312 passed (312); record f77557bfec61820a`
  - `npx vitest run` of the three test files of the task, `emission-throw-sweep`, `layout-problems` and `t-p5-08-adapter-boundary` → 45 passed; the task's own file again with the new rows → 5 passed
  - source guards → 14 files, 267 passed; the eight named files → 312 passed; `verify.test.ts -t "exits 0, writes a schema-valid report"` → passed
  - `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-225`, `check-registries`, `check-links`, `check-ccr`, `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check`, `drt-mutation --check-fresh`, `tsl-census --corpus generality --check`
  - with `TSL_PARTIAL_OK=1`: the 17 static steps of §9.2, check-steps 53 and 75
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- hub `packages/translate/src/expr.ts`: clean with T-P6-234 (the only conflict is the append-only `fixtures/README.md`)
- Baseline-only: no full check (§9.2). Regenerated artifacts: unchanged. Flakes: none.
