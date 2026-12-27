---
id: T-P6-262
title: "A module function that a type predicate claims gives another result is called with its result unchecked, and Lean rejects the module"
phase: P6
lane: translate
status: done
owner: obj-O1
claimed_at: 2026-12-27T02:50Z
size: S
priority: normal
depends_on: [T-P6-232, T-P6-259, T-P6-360, T-P6-372, T-P6-388]
human_gate: null
touches:
  - "packages/translate/test/emission-throw-sweep.test.ts"
  - ".plan/phases/P6-generality/tasks/T-P6-303-callback-with-another-signature.md"
  - "packages/translate/test/known-voids-in-chains.test.ts"
  - "packages/front/test/wider-record-literals.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - ".plan/OBJECTIVES.md"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/verify/report.json"
  - "fixtures/README.md"
  - "lean/TsLean.lean"
  - "lean/TsLean/Oracle.lean"
  - "lean/TsLean/Tests/Oracle.lean"
  - "lean/TsLean/Void.lean"
  - "lean/TsLeanCorpus/Apps/VoidAndReturnRecord.lean"
  - "lean/TsLeanCorpus/Shapes.lean"
  - "packages/cli/src/commands/drt.ts"
  - "packages/cli/test/drt-dropped-void.test.ts"
  - "packages/cli/test/fixtures/drt-dropped-void/input.ts"
  - "packages/cli/test/fixtures/drt-dropped-void/tsconfig.json"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/drt/src/compare.ts"
  - "packages/drt/src/effect-gate.ts"
  - "packages/drt/src/effect.ts"
  - "packages/drt/src/run.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/drt/test/dropped-void-values.test.ts"
  - "packages/drt/test/rest-params.test.ts"
  - "packages/front/src/adapters/async.ts"
  - "packages/front/src/external-reads.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/test/adapter-async.test.ts"
  - "packages/front/test/fixtures/adapter-async/input.ts"
  - "packages/translate/src/block-end.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/effect.ts"
  - "packages/translate/src/expr/absentable.ts"
  - "packages/translate/src/expr/call.ts"
  - "packages/translate/src/expr/claims.ts"
  - "packages/translate/src/expr/element-narrowing.ts"
  - "packages/translate/src/expr/emit.ts"
  - "packages/translate/src/expr/eq.ts"
  - "packages/translate/src/expr/ext-call.ts"
  - "packages/translate/src/expr/fallible.ts"
  - "packages/translate/src/expr/field.ts"
  - "packages/translate/src/expr/lib-call.ts"
  - "packages/translate/src/expr/narrowing.ts"
  - "packages/translate/src/expr/str-concat.ts"
  - "packages/translate/src/expr/truthiness.ts"
  - "packages/translate/src/expr/type-relations.ts"
  - "packages/translate/src/expr/type-test.ts"
  - "packages/translate/src/expr/var.ts"
  - "packages/translate/src/external-operands.ts"
  - "packages/translate/src/externals.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/translate/src/model-run/calls.ts"
  - "packages/translate/src/model-run/claims.ts"
  - "packages/translate/src/model-run/expr/field.ts"
  - "packages/translate/src/model-run/expr/index-read.ts"
  - "packages/translate/src/model-run/places.ts"
  - "packages/translate/src/open-functions.ts"
  - "packages/translate/src/program.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/void-values.ts"
  - "packages/translate/test/callee-option-unwrap.test.ts"
  - "packages/translate/test/claimed-module-function.test.ts"
  - "packages/translate/test/claimed-rest-parameter.test.ts"
  - "packages/translate/test/constant-false-tag-cast.test.ts"
  - "packages/translate/test/conversion-point-guard.test.ts"
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/expr.test.ts"
  - "packages/translate/test/false-theorems.test.ts"
  - "packages/translate/test/fixtures/callee-option-unwrap/input.ts"
  - "packages/translate/test/fixtures/claimed-module-function/**"
  - "packages/translate/test/fixtures/claimed-rest-parameter/**"
  - "packages/translate/test/fixtures/constant-false-tag-cast/dropped.ts"
  - "packages/translate/test/fixtures/false-theorems/src/controls.ts"
  - "packages/translate/test/fixtures/false-theorems/theorems.ts"
  - "packages/translate/test/fixtures/false-theorems/tsconfig.json"
  - "packages/translate/test/fixtures/mutation-model-run/harness.ts"
  - "packages/translate/test/fixtures/omitted-undefined-argument/**"
  - "packages/translate/test/fixtures/unsound-programs/expected-failures.json"
  - "packages/translate/test/fixtures/unsound-programs/src/m01.ts"
  - "packages/translate/test/fixtures/void-element-reads/**"
  - "packages/translate/test/mutation-convert-codec.test.ts"
  - "packages/translate/test/mutation-convert.test.ts"
  - "packages/translate/test/mutation-emit-shapes.test.ts"
  - "packages/translate/test/mutation-emit-types.test.ts"
  - "packages/translate/test/mutation-expr-s02.test.ts"
  - "packages/translate/test/mutation-expr-s06.test.ts"
  - "packages/translate/test/mutation-expr-s07.test.ts"
  - "packages/translate/test/mutation-expr-s08.test.ts"
  - "packages/translate/test/mutation-expr-s09.test.ts"
  - "packages/translate/test/mutation-stmt-funs.test.ts"
  - "packages/translate/test/mutation-stmt-pure.test.ts"
  - "packages/translate/test/nilable-chain-calls.test.ts"
  - "packages/translate/test/nilable-externals.test.ts"
  - "packages/translate/test/omitted-undefined-argument.test.ts"
  - "packages/translate/test/optional-chain-calls.test.ts"
  - "packages/translate/test/port-operation-argument.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/support/conversion-rows.ts"
  - "packages/translate/test/support/false-theorems.ts"
  - "packages/translate/test/support/lean-probe.ts"
  - "packages/translate/test/void-discards-option-void.test.ts"
  - "packages/translate/test/void-element-reads.test.ts"
  - "packages/tsir/src/builtins/external-operands.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/external-operands.test.ts"
  - "packages/tsir/test/value.codec.test.ts"
  - "spec/README.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/011-effect-adapter.md"
  - "spec/components/013-tsl-report.md"
  - "tests/import-layers-translate.test.ts"
  - "vitest.config.ts"
kpis: [TSL-S2, TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-435
---

# T-P6-262 — the claimed result of a module function

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf182-rev-T-P6-232, from its review probes. Loud (the module does not elaborate), never a wrong value seen.

## Goal
The result a type predicate claims of a function is checked where it is called, whether the function is a local, a constant that holds one, or a module function (a constant whose initialiser is the arrow itself).

## Why
```ts
const numOf = (n: number): number | undefined => (n === 1 ? undefined : n)
const makesNum = (f: (n: number) => number | undefined): f is (n: number) => number => true
export function b(n: number): number { return makesNum(numOf) ? numOf(n) + 1 : 0 }
```

`b` is emitted as `let numOf_7 ← numOf n; TsLean.JsNum.add numOf_7 …`, and Lean rejects it: `numOf_7` is an `Option`. The same for a function that gives a record and is claimed to give a variant (`tagR(ofQ(1))`), and for the module constants that call either. `expr.ts#claimedResult` reads the declared type of the callee from `localType`, which knows the locals and the constants, not the functions of the program. A local or a constant (`const held: (n: number) => … = numOf`) is checked.

Added 2026-12-26 by wf185-impl-T-P6-255, also loud: a constant whose initialiser takes fewer parameters than its type says. With `const f: (xs: readonly unknown[]) => number = () => 3`, `takes(f)` is emitted as `takes f`, and Lean rejects the module, as `f` is a value and no function there. `mutation-expr-s02.test.ts` ("is not a thunk when the read's own function type takes a parameter") pins that text. The call `f([1])` is rejected in the same way.

## Read first
- `packages/translate/src/expr.ts`: `claimedResult`, `checksResult`, `localType`, `calleeParams`, the `call` case
- `packages/translate/src/model-run.ts`: `Run.callExpr`, which judges the result by `checksResult`, so it follows the fix
- `packages/translate/test/constant-false-tag-cast.test.ts`: `heldQ`, `resultClaim`

## Instructions
1. Red first: the function above in a function, in a constant and in a callback; a nil, a kind, a record that is claimed a variant, a list; a function of another module; a true claim beside each false one.
2. Take the declared result of the callee from its declaration, whatever kind of callee it is. A generic function's result is the instantiated one: a call whose type only instantiates it is not claimed.
3. Also probe the claimed parameters of a module function.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/claimed-module-function.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A claimed function passed on or named again, which is refused (`TSL-E500`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/call.ts`, `expr/claims.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-27T02:50Z · obj-O1 · claimed (slice of O1)
- The slice is this task and the `void` half of T-P6-303: a value of type `void` may be any value, and the model took it for `undefined` (`log(n) === undefined` is proved for a `log` that gives `n + 1`). The other half of T-P6-303 (`xs.map(g)` ignores the index) stays there.
- `depends_on` += T-P6-372 (merged: the layers of the translator), T-P6-388 (it rewrites `Holder.#heldRecord` of `held-types.ts`, where this task adds one line; this task goes to review after it).
- Shared: `held-types.ts` with T-P6-388 (here `passedTo`, `isVariant`, `#declared`, the cases `call` and `var`, and that line), `expr/type-relations.ts` with T-P6-388 and T-P6-279 (here `moduleFunction`, before `claimedFunction`), `convert.ts` with T-P6-279 and T-P6-398 (here the first lines of `plan`), `types/map-type.ts` with T-P6-279 and T-P6-349 (here the nil case of `mapUnion`), and the append-only tables.

### 2026-12-27T04:45Z · obj-O1 · claimed → in-progress (ready but for the merge of T-P6-388)
- Did: two rules.
  1. A `void` may be any value. New `packages/translate/src/void-values.ts`, called by `funs.ts` for each function and constant: a `void` is dropped or handed on as a `void`; an operator, a test, a template, a library member that compares, prints or tests it, or a place of another type is refused (`TSL-E500`), unless the value is shown to be `undefined` (a function of the program, or a local that holds a literal, whose every `return` gives nothing or such a value). `convert.ts#plan`: any value converts into `void`. `types/map-type.ts`: `void | undefined` is `void`.
  2. A function of the module is of the type it declares, not of the type of the constant it initialises or of the one a predicate claims (`expr/claims.ts`: `widening`, `calleeType`; `expr/type-relations.ts`: `moduleFunction`). What the constant widens is converted, what is claimed is checked, and an argument past the last parameter is evaluated and dropped.
- False theorems, proved in Lean before and refused now: `void_constant` (`log(1) === undefined` for `const log: (n: number) => void = (n) => n + 1`, `$r = some (.ok true)`, Node `false`) and `void_constant_or` (`(log(1) as number | undefined) ?? 3`, 3, Node 2), in `false-theorems/`. The other observers are in `unsound-programs/src/m01.ts` (about 45 programs) and `claimed-module-function/void.ts` (43 reads refused, 25 uses kept).
- Acceptance: `npx vitest run packages/translate/test/claimed-module-function.test.ts` → exit 0, 3 passed. `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files. `node scripts/record-tsir.mjs --check` → exit 0, 402. `unsound-programs`, `false-theorems` with three others → 0 failed. 106 files of hand-built programs → 3004 passed, the one failure was a call written at another type than its function gives and is corrected (27 of 27 in its file). 20 files that use a program whose output changed → 328 passed. CLI (`drt`, `pipeline`, `verify`, …) and `convert-parity-end-to-end` → 213 passed.
- Probes: 59 mutants by hand. 7 survived at first: 5 are killed by rows added to `void.ts`, one branch was not needed and is gone, and one was a rewrite with the same meaning (`passedTo`), which is taken back.
- Compared: `node scripts/compare-outputs.mjs` → 18 of 616 programs changed, all fixtures; no app and no corpus file.
- Newly refused, each reads a `void`: `claimed-element-types/input.ts#okFromVoid` and `external-lossy-arguments/input.ts#voidFrom` (`Array.from({ length: n }, (x: void) => x === undefined)`), `unchecked-element-as-unknown/input.ts#voidPattern`, the reads of a `void[]` now in `void-element-reads/void.ts`, the functions with a `void` parameter they read in `omitted-undefined-argument/void-read.ts`, and in `unsound-programs` `r3` v3 v4 v9, `r8` o4 o5 o6, `s11` voidCb, which were false (7 rows left `expected-failures.json`). No longer refused: the 7 `dropped…` and 7 `of…` of `constant-false-tag-cast/dropped.ts`, and `listAndMore`, `noneGiven`, `oneGivenTwo` of `claimed-rest-parameter`. Refused with another code: 7 of `claimed-rest-parameter` (`TSL-E512` for `TSL-E500`), 12 of `r3` and `r8` (`TSL-E500` or `TSL-E507` for `TSL-E512`).
- Rows of tests that said a `void` is `undefined` (`mutation-expr-s02`, `s06` to `s09`, `expr`, `convert`, `mutation-convert`) now say it is refused, or dropped.
- Deviations: (1) the slice takes the `void` half of T-P6-303. (2) One line of `Holder.#heldRecord`, which T-P6-388 rewrites: a trial merge with its branch (3b095aee4) has no conflict, and the tests pass there; this branch waits for its merge.
- Open: an exported `f(): void { return log(1) }` gives 2 in Node and `()` in Lean. No program of the model can read it, and the gate reports it as a divergence, as before.
- Next: rebase after T-P6-388, the targeted tests again, status review.

### 2026-12-27T09:55Z · obj-O1-rev-262 · changes requested (stays in-progress)
Reviewed: edf0e3002 rebased onto 6bbcc8493 (T-P6-388 merged) = 8535f840a. Both false theorems of the task are proved on `main` (`false-theorems.test.ts` with the source of `main`: `void_constant`, `void_constant_or`) and refused on the branch. But the branch still proves false statements about a `void`. Each program below was run in Node and in real Lean: Node says `false`, Lean proves `k().run = some (.ok true)` (`#print axioms`: none, or `propext`). With `const log: (n: number) => void = (n) => n + 1`:
- [x] **F1, an async function counts as one that gives nothing.** `const cb: () => void = async () => {}`; `cb() === undefined`: Node `false` (it gives a promise). Also `eqU(cb())`, the template of the test, and `const g: () => unknown = cb`. `#givesUndefined` and `isClosed` look at the `return`s only. The same value on `main`.
- [x] **F2, `widening` takes a `void` to another type and nobody judges it.** It is no flow site, so `refuseVoidReads` does not see it. On `main` Lean rejects these modules, except the last, which is false there too: the branch makes a loud failure a silent false value.
  - `const lied: () => unknown = (): void => log(1)`; `lied() === undefined`, also named (`const g = lied`), passed (`applyU(lied)`) and with a parameter
  - `const gives: () => { readonly v: unknown; readonly n: number } = (): Holds => ({ v: log(1), n: 1 })`; `gives().v === undefined`
  - `const givesList: () => readonly unknown[] = (): void[] => [log(1)]`; `givesList()[0] === undefined`
  - `const nested: () => () => unknown = () => (): void => log(1)`, or `= (): (() => void) => five`; `const g = nested(); g() === undefined`
  - `const takesU: (x: void) => boolean = (x: unknown) => x === undefined`; passed to `(f: (x: void) => boolean) => f(log(1))`
  - `const takesUs: (xs: readonly void[]) => boolean = (xs: readonly unknown[]) => xs[0] === undefined`; `takesUs([log(1)])` (a named list is refused: the literal is judged against the type of the constant, not that of the function)
- [x] **F3, a claim of a `void` is taken as shown.** A type predicate, or an assertion function, narrows the read to `undefined`; `isUndefined` and `isVoid` look at the type of the expression, not at the one the value is held at. Lean rejects the first five on `main`, and `main` refuses the last (`TSL-E512`).
  - `(_x: void): _x is undefined => true`; `const r = log(1); isUndef(r) ? r === undefined : false`, also `` `${r}` `` (Node `2`, Lean `undefined`) and `eqU(r)`
  - `function assertsU(_x: void): asserts _x is undefined {}`; `assertsU(r); return r === undefined`
  - `(_h: Holds): _h is Holds & { readonly v: undefined } => true`; `h.v === undefined`, also when `h` is given to a wider record
  - `(_h: readonly void[]): _h is readonly undefined[] => true`; `h[0] === undefined`
  - `(_f: (n: number) => void): _f is (n: number) => undefined => true` of a local `f = log`; `f(1) === undefined`
  - `(_f: () => void): _f is () => undefined => true` of a local `f: () => void = five`; `f() === undefined`

### 2026-12-27T11:15Z · obj-O1-rev-262 · the rest of the review (status in-progress)
Tree judged: 8535f840a (edf0e3002 rebased onto 6bbcc8493, no conflict). F1 to F3 of the entry above stand and each blocks. One correction there: "`h` given to a wider record" is false for the predicate `_h is { readonly v: undefined; readonly n: number }`; with `Holds & { … }` it is refused.
- **Red rows for F1 to F3**: 20 functions in `unsound-programs/src/m01.ts` from `asyncNothing` to `claimedCallback`, plus `chosenFunction` and `tupleUnknown`, which pass today and are aimed at survivors v14 and v8 below. `npx vitest run packages/translate/test/unsound-programs.test.ts` → exit 1, the 20 rows are wrong values, together and alone. They are not in `expected-failures.json`: the fix makes them green.
- **What the fix must hold.** F1: a function known to be async gives a promise, so it is not closed unless its result is awaited; `const x = await nada()` is shown today and must stay so, and `await lies()` is refused today and must stay so. F2: the step in `widening` needs the same judgement as a flow site (`turns`), for what the function gives and what it takes. F3: whether a value is a `void` is asked of the type it is held at, not of the type a claim gives the expression.
- [x] **F4, survivors.** 22 mutants of mine: 13 killed, 9 survive the tests I ran (`claimed-module-function`, `claimed-rest-parameter`, `convert`, `mutation-expr-s06`, `s07`, `void-element-reads`, `omitted-undefined-argument`; `unsound-programs` was not run against them). For each: a row that kills it, or the branch goes.
  - `isUndefined`: v1 `libConst` gives false; v2, v3 the two tests of a held `void` before `forEach`/`clear`. `forEach` gives `undefined` whatever it is given, so v2 and v3 only refuse a right program: `[1].map(log).forEach(() => {}) === undefined`
  - `#turned`: v7 the values of a map, v8 a tuple taken as a list, v9 the arguments of a library type. For v7 and v9 I found no program the front end lets through
  - `isClosed`: v14 only the first arm of a chosen function
  - `refuseVoidReads`: v10 the test of a loop, v11 the value of a `switch`: TypeScript (TS1345) and the front end (`TSL-E235`) refuse these first, so a hand-built row or no branch
- Killed: the undo of a tentative answer, map keys, parameters in `#turned`, its last line, `set` as a holder, fields of a literal, constants, `converted.absent`, `claimsTag` in `widening`, the dropped arguments, the fields and the tag in `isVariant`, a spread past the last parameter.
- Right in Node and Lean: extra arguments are evaluated in order and a throw in one is kept (`one(1, boom(3))`, `one(boom(2), boom(3))` throws the first, `(...xs) =>` declared with one parameter, `await` in one, nested). Refused as they should be: about 70 other reads of a `void` (casts, `!`, `typeof`, text, JSON, `Object.values`, tuples, destructuring, `Map#get`, spreads, generics, `reduce`, `switch`, `try`/`finally`, three functions that call each other, `await`, another module).
- Losses: of 29 ordinary programs none is newly refused; one right program of the probes is: `generic(noop())` with `<T>(x: T) => x === undefined`, as the instance at `void` is shared by every caller (accepted: the instance must hold for any caller). `{ onClick: () => 5 }`, a list of handlers, `const f: Handler = (n) => [n].length` and `cb: () => 5` are newly accepted. The refusals the handoff lists are needed: each reads a `void` the caller may fill. Minor: the message at an operator does not say where the read is, one at a flow site does.
- Changed rows of existing tests: all read; each follows from the rule, none is bent. The 7 programs that left `expected-failures.json` are refused (`TSL-E500`), so no longer false.
- `node scripts/compare-outputs.mjs --base 6bbcc8493 --head 8535f840a` → 18 of 616, no app and no corpus file. Newly refused: `okFromVoid`, `voidFrom`, `voidPattern`, the readers in `void-read.ts`, `void-element-reads`, and `r3`, `r8`, `s11`, `m01` of `unsound-programs` (three projects hold those files); newly emitted: 4 of `claimed-rest-parameter`, 14 of `dropped.ts`; only the text of the refusal: `array-claimed-nils`. I did not trace the changes of `field-added-by-predicate`, nor of the projects where mainly the TSIR changed (`null-undef`, `optional-chain-calls`, `nilable-*`, `void-discards-option-void`, `callee-option-unwrap`): no declaration changed its status or code there.
- Acceptance: `claimed-module-function.test.ts` with five others → 6 files, 49 passed, before my rows. 13 other files the diff affects → 471 passed. `gen-corpus-lean.mjs --check` → exit 0, 158 files. `record-tsir.mjs --check` → exit 0, 404, before my rows; with them 4 problems (the recordings of `unsound-programs` and `false-theorems`): make them again after the fix.
- Not run: the pre-merge gate, as the slice does not merge.
- The exported `f(): void { return log(1) }`: the comparison with Node leaves out every place of type `void` in a result (also `{ v: void }`, `void[]`, `Promise<void>`) and compares the rest, the effects and the faults. One line under O1 on `main`.
- T-P6-303 stays open for the index half, and its boxes say so.
- Next: the author fixes F1 to F4 and rebases on `main` (T-P6-388 and T-P6-361 are there).

### 2026-12-27T13:10Z · obj-O1 · F1 to F4 answered with another design; waits for the merges before it (in-progress)
- **The design.** The first version kept `void` as Lean's `Unit` and refused each read it knew of (design a). F1 to F3 are three ways round such a list, so the type itself now says it (design b): `TsLean.JsVoid` is a Lean type of its own, any value converts into it, nothing converts out, and nothing in the translator makes a `()` of one. A place without a guard is a Lean type error, not a false theorem. Where the body of a function shows that it gives nothing, a pass writes its result as `undefined` before the emission (`void-values.ts#atKnownVoids`), so ordinary code keeps its proofs. b costs a new form of the value codec and the records of `void` functions that are no longer `BEq`.
- F1: `unsound-programs` has the rows; one more hole of the kind, an async function behind an optional or a hiding type (`const f: () => void = async () => {}`), is refused by the front end (`TSL-E406`, `adapters/async.ts#hidesPromise`). F2 and F3: refused, all 20 rows are green, none is in `expected-failures.json`.
- One more way out, found when I looked for them: a value thrown under the opaque carrier (`throw log(n)`, `throw xs` for a `void[]`) went through the codec as `undefined`. It is refused (`TSL-E500`), through lists, tuples, options, maps, records, unions and named types.
- **Nothing converts out**: probed through the codec, DRT, generics at `void`, `unknown`, optional and union types, `Promise<void>`, `await`, `Promise.all`, JSON, `String`, spreads, destructuring, `Map`, `Set`, `Object.values`, and the callbacks of the library. Each is refused by the front end or the translator. I found no place that only Lean catches.
- **The question about the codec.** `{"undef": true}` was written for any value at a `void`, so a run reported an agreement that nobody checked. `tsir/value.ts` now has no encoding for a value that is not `undefined` there; the gate (`drt/run.ts`) leaves the place out, compares the rest, and counts the case: `FunctionReport.dropped`, `totals.dropped`, and in the summary "in N of them a value at a void place was not compared". Tests: `packages/drt/test/dropped-void-values.test.ts` (8), `packages/cli/test/drt-dropped-void.test.ts` (real Lean, 140 cases of which 100 counted). The line under O1 is removed. No new `tsir` version: the schema stays as it is.
- **F4**: about 95 mutants by hand on the translator, 20 on the codec and the gate, 6 on `hidesPromise`. Each that survived has a row now, or its branch is gone (the constant and the option of a `void` in `refuseVoidReads`, the tests of `void` in `open-functions.ts` and in the narrowing of a local, the kind of the parent in `hidesPromise`).
- Ordinary code: `await` of a `Promise<void>`, a `void` function as the last call of another, a dropped, held, listed or returned `void`: 52 `kept…` rows of `void.ts`; 70 `read…` rows are refused. The message at an operator says where the read is.
- Lost: `const f: () => void = async () => {…}` (write `() => Promise<void>`); a generic at `void` that reads its argument (`generic(noop())`); a constant of declared type `void` that is read as `undefined`; `BEq` and `Repr` of a record that holds a `void`. A theorem that equates two `void`s says only that both were dropped.
- Left for the one rebase (on O5 and T-P6-352): the recordings, the numbers of the spec revisions, `compare-outputs` by class, `gen-corpus-lean --check`, the touches. A trial merge with `tsl/O1-tag-of-a-variant` on O5 passes 1999 tests of the 49 changed files; the one that failed is a row of O5's own (`mutation-convert.test.ts`, "two variants of a union, in another order").

### 2026-12-27T14:10Z · obj-O1-rev-262 · second look: the code is right after one repair; waits for its last rebase (in-progress)
- **One hole, repaired here.** `JsVoid` had one constructor, so Lean proved every two `void`s equal, and with it a false statement: for `(f: (x: void) => string) => f(say("a")) === f(say("b"))`, `const say: (s: string) => void = (s) => s`, "true for every `f`" had a proof. Node says false for `f = (x: unknown) => JSON.stringify(x)`. The same through a field, a list, and `undefined` beside a `void`. Now `JsVoid` has more than one value and `JsVoid.of`, an opaque function, makes each one: which it is cannot be proved. `convert.ts`, `element-narrowing.ts` and `narrowing.ts` emit `(TsLean.JsVoid.of x)`; `dropped` is that of `undefined`. A `void` compared with itself is still proved equal. New test "two `void`s are not provably equal", red with the old definition (4 of the 5 statements proved).
- **Reads.** The 20 rows are green. About 110 new programs, Node beside Lean: generics, `Promise<void>`, async constants behind a choice, a cast, parentheses, a list or an argument, `throw`, `try`/`finally`, loops, `never`, recursion of three, records, unions, maps, lists, library callbacks, `reduce`, a function assigned later. No false value. Classes, overloads and generators are refused by the front end.
- **Ordinary code.** The earlier programs and the new ones (an argument past the last parameter, `switch` over `void` calls, a `void` call last) are accepted with Node's values. Still refused although right: a read of `[1].map(noop)[0] === undefined`, `m.has(k)` on a map of `void`s built from entries, `let v: void = noop(); v === undefined`. None is common.
- **The comparison.** The count is in the report of the function, the totals, the blind spots and the summary line. What is beside the `void` is compared, a fact outside it is still a violation. Only a value inside a larger result that cannot be copied out of the worker makes the case unencodable, as the spec says.
- **Mutants.** 21, the nine survivors of the first look among them or their successors: 19 killed. Two (`mutable` in `#initsOf`, a function that is no literal in `#isClosed`) change no answer: another place refuses the program (three rows added, `readReassigned`, `readReassignedFunction`, `readFromRecord`).
- Run: 15 files, 493 tests green with the repair (unsound-programs, false-theorems, both comparison tests among them).
- Left for the last rebase: other recordings, spec revisions, compare-outputs, the gate.

### 2026-12-27T16:00Z · obj-O1 · rebased onto T-P6-302, in-progress → review
- **The train**: the commits up to aa9f366e4 are one commit on T-P6-302, which is on slice 3 of O5; the repair of the second look (294bb9b32) follows as it was. The conflicts were `element-narrowing.ts` (my message, the arguments of O5), two import lists, `isVariant` in `held-types.ts` (`tagOfRecord` of O5), the rows of `claimed-rest-parameter.test.ts` and the change rows of the specs. `spec/README.md` is 1.441, EL-COMP-005 1.47, EL-COMP-008 1.133, EL-COMP-009 1.40, EL-COMP-011 1.24, EL-COMP-013 1.31.
- **`String.raw`**: a `void` as a substitution is refused, TSL-E500, in the call form (`readRaw`, a new row) and TSL-E206 in the template form, which is refused for any value. What was seen to be accepted ran on T-P6-322, which does not have this change.
- **Correction of 14:10Z**: the theorem that is true for every `f` is not false; `a:function-input` covers it already. `JsVoid.of` stays: two `void`s are not provably equal.
- **Three rules of the repository were red and are repaired**: `void-values.ts` walked TSIR as untyped JSON, and the walk is now `withChildren` of `program.ts`, the file for that; `provedNames` moves to `support/lean-probe.ts`, because `support/false-theorems.ts` starts the front end; `rest-params.test.ts` gave `nodeCall` a codec without `form`. The new DRT test is in `SPAWNING_TESTS`.
- **Outputs** (`compare-outputs.mjs --base 460582eb9`): `39 of 636 programs changed (outcome 30, TSIR 13, Lean 26); 2 new, 0 gone`. Declarations that existed and changed: emitted → refused, 10 (`okFromVoid`, `voidFrom`, `voidPattern`, `v3`, `v4`, `v9`, `o4`, `o5`, `o6`, `voidCb`: each reads a `void`, which may be any value); refused → emitted, 15 (`ways-out-of-a-program` `s9`, the fourteen of `constant-false-tag-cast/dropped.ts`: a `void` is dropped); refused under another code, 19 (the declarations of `r3.ts` and `r8.ts` that read a `void`, seven of `claimed-rest-parameter/refused.ts`). The rest is new or moved source of the fixtures, the shapes whose member gives `JsVoid` for `Unit`, and messages. After the move of the walk: `0 of 636`.
- Evidence: `npx tsc -p packages/tsconfig.json` → exit 0. 159 test files (the tests of the change, `unsound-programs`, `false-theorems`, `construct-coverage`, every `mutation-expr-s*`, `convert*`, `void*`, DRT, TSIR, verify) → 4491 passed, 8 failed: seven are the repairs above and of T-P6-302, repeated and green; the eighth is `vitest-projects` (d), two lines of `SPAWNING_TESTS` that come with T-P6-352. `ts-lean drt --profile pr` → PASS, 27604 cases, one blind spot more in the report. `ts-lean verify --gate` → pass. `gen-corpus-lean.mjs --check` → 158 files byte-identical.
- Left: three right programs that are refused, under O8 of `.plan/OBJECTIVES.md`. The DRT mutants of the modules this task changes are repeated once the full report of T-P6-352 is on main. `pnpm check` is for the train (§9.2).

### 2026-12-27T16:35Z · obj-O1 · one more red test (found by obj-O9, status review)
- `name-capture.test.ts`, "over every translator fixture": `keptThrown` of `void.ts` is the first fixture that emits the encoder of an open union, whose binder was `u` (`codec.ts`). No term of the source is in its scope. It is now `x`, which the test knows as the binder of a closed term, so the test is as strict as before. `gen-corpus-lean.mjs --check` → 158 files byte-identical; 22 test files over the codec, the oracle, the names and the fixtures → 577 passed.

### 2026-12-27T21:00Z · obj-O1-rev-262 · the rebased branch at c50f58257: approved, review → done
- **After the move**: the typed walk of `void-values.ts` does what the untyped one did (`withChildren`; read, and 0 of 636 programs changed by the handoff). The binder `x` in `codec.ts` is a closed name. The helper of the test only moved.
- **The ten functions that are refused now**: `v3`, `v4`, `v9`, `o4`, `o5`, `o6` and `voidCb` read what a callback `() => void` from outside gives; all seven were in `expected-failures.json`, so main stated something false of them. `voidPattern(xs: void[])` said always true; `[1].map(log)` is a `void[]`. `okFromVoid` and `voidFrom` were right on main: `Array.from({ length: n }, (x: void) => x === undefined)`. That is a loss of one spelling: `(x: undefined) =>` and `(_: void, i) => i` are emitted. It is in the line of O8. The 15 that are accepted now are judged by the handoff alone.
- **Correction** of my entry of 14:10Z: the theorem that is true for every `f` was covered by `a:function-input`.
- **Repaired in the train**: the panic sweep lists the call signatures this task reads, and `known-voids-in-chains.test.ts` holds the chains of a known `void`: which functions give `undefined` is decided over the calls, without a stack as deep as the chain (obj-O7; read and right).
- `emission-throw-sweep.test.ts` holds both readers of an unknown node: the void pass reads a program first now, and its walk refuses it as `held-types.ts` does.
- **Found by the generated test of T-P6-303, repaired in the train**: `const g: (a: number) => void = () => { }; g(1)` was rejected by Lean, and main accepts it. `#retyped` gave a literal the whole type of its place where only the result changes; it keeps its own parameters now, and the flow into the place converts it. 10 rows in the fixture. The class, by a generator: 8 forms of literal (none, one, two, a rest, a default, optional, untyped, wider) at 12 places (constant, module constant, variable, second name, choice, cast, field, element, result, parameter, callback of the library, both results) with 5 results: 574 programs in Lean against Node. Beside `forEach` and one form of `map`, whose stand-in externals give no answer on main either, each is Node's value or a refusal, and nothing main accepts is lost. No emitted text of the corpus changed.
- **Gate of the train** (T-P6-344, T-P6-299, T-P6-302, T-P6-262, T-P6-322 in one branch, `node scripts/gate.mjs`) on 83e52ed82: 29 checks green, tree 91362bf10. Suites: front 12421, translate 5022, tsir 2394, cli 1095, drt 759, smt 365 passed. Not run here: the full `pnpm check`, which the sentinel makes after the merge.
