---
id: D-03
title: "Where do built-in model rows live, and what does a row hold, when the translator may depend only on @ts-lean/tsir and recognition is by declaration origin?"
status: decided
decided_by: fork-d03-builtin-rows
date: 2026-09-30
epics: [BLT]
adrs: [ADR-EL-004, ADR-EL-005, ADR-EL-012, ADR-EL-016, ADR-EL-002]
reopens: []
human_gate: null
---

# D-03 — One ES built-in catalogue in `@ts-lean/tsir`, with the chosen call form recorded in TSIR

## Question

Everything the pipeline knows about a JavaScript built-in once its origin is resolved is spread across tables in three packages. That includes:
- whether it is modelled;
- which call shapes the Lean facade models;
- what it does to its operands (writes, retention, fresh results, live views, reflective reads, membership, thrown errors, callback flows);
- which Lean facade function and argument layout the translator emits.

Adding one built-in touched five source files in two packages (T-P2-30: ff09f81b and 20d72576). The gaps between the tables are where bugs sit (T-P2-59). The translator may import only `@ts-lean/tsir` (ADR-EL-004, ARCHITECTURE §3). Library recognition must stay origin-based (ADR-EL-005), and Effect must stay a library adapter outside the core (ADR-EL-016). Where a unified row lives, and what it holds, is therefore a cross-package contract decision, not an implementation detail.

## Constraints

- **ADR-EL-004.** TSIR is the versioned contract between front and translator; the translator depends on `@ts-lean/tsir` only. A schema change is a new `tsir/0.x` minor with a lossless reading of older documents, or a major. See `packages/tsir/src/version.ts` and spec 005 §8.
- **ADR-EL-005.**
  - Recognition starts from the checker symbol.
  - Model ids are "stable registry keys" (spec 005 §7). `libCall.model` stays the origin-exact id (`lib:es/ReadonlyArray#prototype.map`).
  - Canonicalisation may happen in a lookup, never by rewriting what the origin resolver produced.
- **ADR-EL-016.** Effect rows stay in the library adapter (`packages/front/src/adapters/effect.ts`, `registry/effect.ts`). No Effect name may enter a core package.
- **ADR-EL-002.** The package set is fixed (`tsir`/`front`/`translate`/`drt`/`smt`/`cli`). A new package needs an ADR change, which is a human gate.
- **ADR-EL-012.** Reflective operations require exactness; identity operations only on primitives. The built-in facts feed both rules.
- **PROTOCOL §8.** `packages/front/src/registry/<area>.ts` is an append-only, auto-discovered file per area. Whatever replaces it must keep "one file per area, no conflicting shared edit".
- **In-flight `.plan` tasks.** T-P2-55 (claimed) touches `packages/translate/src/expr.ts`. T-P2-56 (claimed) touches `packages/front/src/lower/module.ts`. T-P0-67 (todo) fixes tuple element flags in `packages/front/src/types.ts`, and the `new Map(entries)` form needs it. The BLT tasks must not overlap an in-flight task's `touches` (PROTOCOL §3.4).
- **Boundaries with parallel decisions.**
  - D-02 (flow positions) owns how flows are enumerated. It consumes this catalogue's callback-flow facts.
  - D-09 (checker adapter) owns how checker signature facts are read. BLT needs one small "call shape facts" read from it.

## Inventory: what exists today (verified on `main` @ 87316129)

### Built-in fact tables: 26

22 are about ES built-ins; 4 are in the Effect adapter.

| # | Where | What it knows |
|---|---|---|
| 1 | `front/src/registry/es.ts:33–108` `areaEntries` (owner union at :13) | status `modelled`/`opaque`, `arity`, `throws`, owners Array **and** ReadonlyArray, Set **and** ReadonlySet listed twice |
| 2 | `front/src/registry/effect.ts:26–47` | Effect rows (status `adapter`/`block-owner`, arity) |
| 3 | `front/src/adapters/effect.ts:55–66` `ROWS` | the same Effect arities again |
| 4 | `front/src/adapters/effect.ts:856–867` `DATA_FIRST` | display form of each Effect row |
| 5 | `front/src/lower/expr.ts:54–66` `LIB_CONSTS` | spelling → constant id |
| 6 | `front/src/mutating-members.ts:107–139` `MUTATING_MEMBERS` (+ `ITERATOR_OWNER` :142) | which member writes which operand, returns it, or is indirect |
| 7 | `front/src/mutating-members.ts:216–224` `FRESH_RESULTS` | members returning a fresh container |
| 8 | `front/src/ownership/local.ts:151` `SLOT_DUPLICATING` | `fill`, `copyWithin` (**member name only, no owner**) |
| 9 | `front/src/ownership/local.ts:159–160` `LIVE_VIEW_OWNERS`/`LIVE_VIEW_MEMBERS` (+ `valueOf` :176–178) | results sharing the receiver's slots |
| 10 | `front/src/ownership/local.ts:183–196` `NON_RETAINING_OWNERS` | owners whose members keep no argument |
| 11 | `front/src/ownership/local.ts:200–209` `NON_RETAINING_OBJECT_STATICS` | the same, for Object statics |
| 12 | `front/src/ownership/params.ts:244–262` `THROWING_READS` | members that can throw (keys `StringConstructor`, `NumberConstructor`, …) |
| 13 | `front/src/ownership/params.ts:265` `NEEDS_INITIAL` | `reduce`/`reduceRight` throw only without an initial value |
| 14 | `front/src/ownership/params.ts:277` `ELEMENT_TO_STRING` | `join`/`toString`/`toSorted` stringify elements |
| 15 | `front/src/ownership/exact.ts:128` `OWN_KEY_READERS` (+ JSON.stringify / Object.assign in `reflectiveReads` :143–160) | reflective reads |
| 16 | `front/src/ownership/exact.ts:818–819` `ELEMENT_CALLBACKS`/`FOLD_CALLBACKS` (+ sort/toSorted/map/concat/forEach cases in `libraryFlows` :828–870) | what a member passes to its callback (**member name only, owner ignored**) |
| 17 | `front/src/ownership/integrate.ts:101` `MEMBERSHIP` | identity-keyed searches |
| 18 | `front/src/ownership/realm.ts:54–65` `REFLECTED_OPERATIONS` | TSL-E310 operations, **keyed by callee text, and never called from `src/`** |
| 19 | `front/src/lower/call-flows.ts:37` `ELEMENT_CONTAINERS` | lib container *types* by symbol name (type-level: D-02/D-09 boundary) |
| 20 | `translate/src/expr.ts:73–133` `LIB_CALL_TABLE` | facade fn, monadic, receiver position (both owners spelled out) |
| 21 | `translate/src/expr.ts:70` `SET_HAS_MODELS` | the two `has` ids |
| 22 | `translate/src/expr.ts:140–156` `INDEX_CALLBACK_ROWS` | index-passing forms (owner × method expanded) |
| 23 | `translate/src/expr.ts:165–178` `LIB_CALL_FACADE_NAMES` | six facade names **hand-listed** beyond the table |
| 24 | `translate/src/expr.ts:186–189` `DEFAULT_SORT_ROWS` | comparator-less sort by element kind |
| 25 | `translate/src/expr.ts:304–315` `LIB_CONST_VALUES` (+ `undefined#value` special cases :479, :1187) | constant values |
| 26 | `smt/src/encode.ts:70–75` `ROUNDING` | Math rounding ids the SMT encoder models |

### Call-shape rules embedded in code: 4 functions

- `front/src/lower/expr.ts:574–611` `unmodelledCallShape` and `:617–624` `callbackShapeRejection`: arity and callback parameters.
- `front/src/lower/expr.ts:652–715` `typedShapeRejection`: element kinds, `Set#has` keys, predicate results.
- `translate/src/expr.ts:195–212` `libRow`: **re-derives** the front's decision from TSIR types (index arity, sort element kind, number-keyed sets).
- `translate/src/expr.ts:711–751`: six per-model argument-reshaping branches (`split`, `Math.max/min`, `Set` constructor, `Set#has`, `slice`, `includes`/`indexOf`).

### Id-string parsing idioms: 12 distinct

1. `mutating-members.ts:171` `parseBuiltinMember` regex.
2. `local.ts:216` a second regex plus a `Constructor$` strip.
3. `exact.ts:143–146`: `lastIndexOf('#'|'.')` plus `owner.includes("Object"|"JSON")`.
4. `exact.ts:830–832`: the same trick, member only.
5. `integrate.ts:101`: regex.
6. `lower/expr.ts:575`, `:662`, `:684`: regexes; `:653`: literal compares.
7. `lower/expr.ts:488`, `:834`: `includes("#prototype.")`; `:1714`: `includes("Array#prototype.")`.
8. `.endsWith("#constructor")` at `local.ts:144`, `local.ts:305`, `effects.ts:143`, `receiver-mutation.ts:63`.
9. `adapters/effect.ts:626` `rowLabel`.
10. `translate/src/expr.ts:718–744`: literal-id compares.
11. `registry/index.ts:29` `modelIdForOrigin` (a builder).
12. `lower/expr.ts:450`: the constructor id is built inline outside the registry.

Separately, `realm.ts` keys its table by callee **text**, which ADR-EL-005 forbids.

### Owner aliases handled independently: 12 places

Tables 1, 6, 7, 9, 10, 12 and 20–22, plus `local.ts:219` (the `Constructor$` strip), `params.ts:315`, `exact.ts:149` (loose `includes("Object")`), `integrate.ts:101` and three `lower/expr.ts` regexes.

### Dead data found

- **`LibraryModelEntry.arity` is never read.** No read site exists in `packages/front/src`; the Effect adapter uses its own `ROWS`.
- **Six registry rows never match.** They are `lib:es/Number#isInteger|isFinite|isNaN` and `lib:es/Object#keys|entries|hasOwn`. The origin resolver names the constructor interface (`front/src/origin.ts` `esOrigin`: `owner = symbol.getParent()`), so the ids are `es/NumberConstructor#…` and `es/ObjectConstructor#…`. The goldens contain `x:es/NumberConstructor#isInteger` ×4. The comment at `exact.ts:137` ("`Object.keys(p)` lowers to a registered libCall") is stale; it is an `extCall x:es/ObjectConstructor#keys`.
- **`reflectedOperationRefusal` (`realm.ts:67`) has no caller outside its test.** TSL-E310 for `Reflect.get/has/ownKeys` is not enforced.

### Probe on `main` (scratchpad `d03probe/`, `ts-lean extract --out`)

| Source | Today | Consequence |
|---|---|---|
| `Object.keys(p)`, `p: P` not exact | refused TSL-E305 | correct |
| `Object.hasOwn(p, "x")`, same `p` | **extracted**, `extCall x:es/ObjectConstructor#hasOwn`, no exactness finding | an excess key `x` is observed at run time, but the model's opaque external is a function of the key-erased value (an R-Exact gap, ADR-EL-012) |
| `Reflect.has(p, "x")` | **extracted**, no TSL-E305, no TSL-E310 | same gap, plus the dead realm refusal |
| `new Map<string, number>(m)` (a map argument) | **extracted**, `libCall lib:es/Map#constructor` with 1 argument | `JsMap.empty m` does not elaborate (T-P2-59) |
| `new Set<number>(s)` (a set argument) | **extracted**, `libCall lib:es/Set#constructor` with 1 argument | `List.map key s` over a `JsSet` does not elaborate (a T-P2-59 sibling, unfiled) |
| `new Set<string>("ab")` (a string argument) | **extracted**, as above | `List.map key` over a string term does not elaborate (unfiled) |
| `s.slice(1)`; `xs.map(f, undefined)` | `extCall x:es/String#prototype.slice` / `x:es/ReadonlyArray#prototype.map` | **absent from `module.externals`** because the id is registered (`lower/module.ts:1266` keys on "registered", not on "lowered to an extCall"); unregistered ids like `x:es/NumberConstructor#isInteger` are listed |

## Options considered

### Option A: an ES built-in catalogue in `@ts-lean/tsir`, re-derived by every consumer

**Shape.** One module under `packages/tsir/src/builtins/` holds a typed id parser, owner canonicalisation, one row per ES member (facts plus call forms), constants, and a pure `selectForm` over TSIR types. Front and translate both call `selectForm`. The translator re-runs it on each `libCall` to find the facade.

**Seam.** The catalogue's interface is shared by front, translate and smt. The TSIR schema is unchanged.

**Depth.** High. One row per built-in; all consumers read it.

**Weakness.** Every consumer re-derives the decision the front took. The translator depends on type-driven dispatch it doesn't own, and the decision is invisible in TSIR. The translator's side of the checker-level rejections (rest parameters, overloads) cannot be re-run, so "front accepted ⇒ translator finds a form" is an invariant that only a test enforces.

### Option B: the front owns the rows; TSIR `libCall` carries translator facts (facade fn, argument order)

**Shape.** `registry/*` grows into the full catalogue in front. The front writes `facade: "TsLean.Array.mapIdxM", receiver: "last"` into the node. The translator becomes table-free.

**Rejected.**
- It puts Lean names into the TSIR contract. ADR-EL-004 separates a semantic IR from the Lean emission, and DRT and SMT read TSIR too.
- Every Lean facade rename would become a TSIR schema change.
- The front would need to know Lean.
- The ownership facts stay front-only, so the "row" is still split: Lean names in front, SMT rounding in smt.

### Option C: two row halves keyed by the same id, a shared typed id parser, and a generated cross-check

**Shape.** Keep `registry/es.ts` and the ownership tables in front and `LIB_CALL_TABLE` in translate. Add `parseBuiltinId` to tsir and a script that cross-checks the two halves.

**Rejected.**
- It is shallow: adding a built-in still edits two to five tables.
- The shape decision is still made twice (`typedShapeRejection` vs `libRow`).
- The ownership facts stay in 13 tables.
- The test layer grows instead of the interface shrinking ("replace, don't layer").

### Option D: a new `@ts-lean/builtins` package imported by front, translate and smt

**Rejected.** It changes ADR-EL-002 (a human gate) for no gain over Option A′. The catalogue is the vocabulary of the TSIR fields `libCall.model` and `libCall.form`, which ADR-EL-004 already assigns to `@ts-lean/tsir`.

### Option A′ (chosen): Option A's catalogue, plus the front records the selected form in TSIR

**Shape.** Option A's catalogue, with `libCall` carrying `form: FormId | null`.
- The front selects the form once, where both the checker and the TSIR types are at hand.
- The decoder validates the form against the catalogue at the TSIR boundary.
- The translator and SMT look the form up in closed, compile-time-exhaustive tables.

Lean names stay in translate. Ownership facts sit in the same catalogue row as the forms. The decision is visible in the goldens.

## Decision

**Option A′.** One **ES built-in catalogue** lives in `@ts-lean/tsir` and is exported as the subpath `@ts-lean/tsir/builtins`. The front records the **call form** it selected in `libCall.form` (`tsir/0.3`). The translator's only library knowledge is a Lean facade table keyed by `FormId`.

### 1. The catalogue

`packages/tsir/src/builtins/` contains:
- `ref.ts`: `builtinRef(id)` / `builtinRefOfOrigin(origin)`, the **only** parser of `lib:es/…` and `x:es/…` ids. `constructorModelId(owner)` is the **only** speller of `#constructor` ids.
- `catalogue.ts`: row types; `builtinRow(ref)`, which is total; `builtinConstant(id)`; `constantBySpelling(text)`.
- `forms.ts`: the `FormId` union; `selectForm`.
- `es/<area>.ts` data files: `array.ts`, `collections.ts` (Map, Set, WeakMap, WeakSet), `string.ts`, `number.ts` (Number, BigInt, Boolean), `math.ts`, `object.ts` (Object, Reflect, JSON, Function), `typed-arrays.ts` (TypedArrays, DataView, ArrayBuffer, SharedArrayBuffer, Atomics), `date-regexp.ts`, `iterators.ts`, `misc.ts` (FinalizationRegistry, …), `constants.ts`.
- `es/index.ts`: an append-only import block of the area files.

It is pure data plus pure functions. It has no `typescript` or `node:` import, is ES-only, and contains no Effect name.

### 2. Owner canonicalisation lives only in `ref.ts`

- `ReadonlyArray` → `Array`, `ReadonlyMap` → `Map`, `ReadonlySet` → `Set` (instance members).
- `<X>Constructor` → a static member of `X`: `ArrayConstructor`, `ObjectConstructor`, `NumberConstructor`, `StringConstructor`, `BooleanConstructor`, `BigIntConstructor`, `MapConstructor`, `SetConstructor`, …
- `CallableFunction` / `NewableFunction` → `Function`.
- The twelve typed-array owners → family `TypedArray`.
- `/(Iterator|Generator|IteratorObject)$/` → family `Iterator`: every instance member advances the receiver.
- `#prototype.m` → placement `instance`; `#constructor` → `constructor`; `#value` → `value` (the global constants).

The spelled owner is kept on the ref (`spelledOwner`, `readonlyView`). **TSIR ids are not rewritten** (ADR-EL-005): canonicalisation is a lookup concern.

### 3. A row

A row is one per canonical member, with owner, member and placement. It holds:
- **`facts`**, the operand semantics every analysis reads:
  - `writes` (operand, returns-operand, duplicates-slots);
  - `indirect`;
  - `result` (value / fresh / operand / live view / the receiver itself);
  - `retainsArgs`;
  - `throws` (a rule: never, always, unless an initial value, unless elements are primitive, and so on, plus the named error);
  - `reflects` (which operand; shallow or deep);
  - `membership` (SameValueZero or strict);
  - `callbacks` (for each callback argument, the value source of each parameter and where its result flows; this is the data D-02's flow positions consume);
  - `callbacksRunSynchronously`;
  - `realm` (`"refused"` for the TSL-E310 operations).
- **`forms`**, the modelled call shapes (spec 014 §6.3 and spec 015). Each form holds:
  - its `FormId`;
  - argument bounds;
  - callback expectations (parameter counts, index position, predicate);
  - an `accepts` precondition over TSIR types;
  - the named error, if the form throws.

  An empty `forms` means **opaque**: the call is the opaque external. Status is derived from forms, never stored.
- **`spec`**, the ECMA-262 section.

Each owner lists its lib members **exhaustively**. A member of a catalogued owner that is missing from the list gets the conservative facts, and fails the lib classification test. An unknown owner is judged by member name, keeping the current `ALL_NAMES` rule: `push` on an unclassified owner writes its receiver.

### 4. Constructors are catalogue rows like any other

**Map constructor forms:**

| Form | Shape | Emission |
|---|---|---|
| `Map.new` | no argument | `JsMap.empty` |
| `Map.new:copy` | a `Map`/`ReadonlyMap` of the same key/value types | the copy is the same value under value semantics; emission `JsMap.copy`, an identity def with a `rfl` lemma |
| `Map.new:entries` | an array of `[K, V]` tuples | `ofEntries` / `ofEntriesM` over keys; needs T-P0-67 |

**Set constructor forms:**

| Form | Shape | Emission |
|---|---|---|
| `Set.new` | no argument | `JsSet.empty` |
| `Set.new:array` | an array of values | today's `ofValues` / `ofValuesM` |
| `Set.new:copy` | a set of the same element type | `JsSet.copy` |

Any other argument is refused with **TSL-E205** and a detail naming the argument kind: a string, an iterator, a non-array iterable, a mismatched element type.

`new Map`/`new Set` is recognised by `builtinRefOfOrigin` on the `new` target's origin, not by `qualifiedText` plus `isEsGlobalAt`. `Array.isArray` becomes a catalogue form whose lowering is the `typeTest` node. `Object.is` becomes a row with `realm: "refused"` (TSL-E207 kept).

### 5. Constants

Constant rows are `{ id, spellings, value }`, where `value` is a number, NaN, ±∞ or `"undefined"`. They replace `LIB_CONSTS` (front) and `LIB_CONST_VALUES` (translate). The checker-symbol test that a spelling really is the ES global stays in front (`libConstOf`, T-P0-54).

### 6. TSIR `tsir/0.3`

- `libCall` gains `form: FormId | null`. It is `null` exactly when `model` is a `pkg:` id (adapter rows, ADR-EL-016).
- **The decoder validates** that `form` belongs to `builtinRow(builtinRef(model)).forms` and that the argument count is within the form's bounds.
- **A `tsir/0.2` document reads losslessly.** The decoder derives each `lib:es` `libCall`'s form with `selectForm` over its TSIR types, with no checker facts. A 0.2 `libCall` that no form accepts (only the constructor shapes above, which were never translatable) fails decoding with a message naming the call. This follows the same "reads losslessly" rule as 0.1 → 0.2 (`version.ts`, spec 005 §8).

### 7. Front consumers

- `LibraryRegistry` composes the ES catalogue with the adapter areas. `registry/es.ts` is deleted. `registry/effect.ts` is built from the adapter's single `ROWS` table; the duplicate arities are removed. `LibraryModelEntry.arity` is deleted.
- `lowerCall` calls `selectForm(row, call, types, callShapeFacts(ctx, node))`. `callShapeFacts` is the only checker-dependent part (callback parameter count, rest flag, single signature), and D-09's adapter supplies it once that lands. `unmodelledCallShape`, `callbackShapeRejection` and `typedShapeRejection` are deleted.
- Every ownership consumer reads `builtinRow(ref).facts`: `effects.ts`, `throws.ts`, `receiver-mutation.ts`, `local.ts`, `params.ts`, `exact.ts` (`reflectiveReads` and the callback facts in `libraryFlows`) and `integrate.ts`. `mutating-members.ts` and the local tables 8–17 are deleted.
- `realm.ts`'s text-keyed table is replaced by `facts.realm`, enforced in `lowerCall` by origin. TSL-E310 then actually fires for `Reflect.get/set/has/ownKeys`, `Object.defineProperty/setPrototypeOf` and `Proxy`. The dead `reflectedOperationRefusal` is deleted.
- `reflects` is classified exhaustively for Object, Reflect and JSON members. `Object.hasOwn`, `Object.prototype.hasOwnProperty`, `propertyIsEnumerable`, `Object.getOwnPropertyDescriptor(s)`, `Object.getOwnPropertySymbols`, `Reflect.has/get/ownKeys/getOwnPropertyDescriptor` and `structuredClone` require R-Exact (TSL-E305) like `Object.keys`.
- `collectExternals` records the ids of the `extCall`s the lowering actually emitted, not "origin not registered". The externals register (ASSUMED trust points) then lists every opaque call.

### 8. Translator and SMT consumers

- `packages/translate/src/facade.ts` defines `FACADE: { readonly [F in FormId]: FacadeRow }`. The type system checks it is complete. Each row holds the Lean names it may emit and an `emit(call)` returning fn, monadic flag and argument layout. The facade choice by element key kind (number-keyed `hasM` / `ofValuesM` / `ofEntriesM`, `sortDefaultStr` vs `sortDefault`) is Lean representation and stays here.
- Tables 20–25 and `libRow` are deleted, along with the six emission branches. The `libCall` case becomes `FACADE[expr.form]`, and the constants come from the catalogue.
- `smt/src/encode.ts` keys `ROUNDING` by `FormId`.

### 9. The Effect library adapter stays in front (ADR-EL-016)

Its `libCall`s carry `form: null`. The future P5 translator half keys by model id in a translate-side adapter module, not in the ES catalogue.

### 10. T-P2-59 is absorbed into BLT

It is fixed by the constructor forms (task BLT-07), together with its two unfiled siblings, `new Set(set)` and `new Set(string)`. The `.plan` file is closed per D-01's integration rule, citing BLT-07.

## Rationale

- **Depth and leverage.**
  - Adding a built-in means one catalogue row, plus one `FACADE` entry if it is modelled, plus the Lean facade and its grid.
  - Today it is 5–7 places in two packages.
  - Every analysis gets every fact for every member through one lookup, `builtinRow(builtinRef(id))`.
- **Locality.**
  - Owner aliases, id parsing and "status agrees with rows" each live in one place.
  - Status is derived from forms, so it can't disagree.
  - `FACADE` is keyed by the `FormId` union, so a missing facade row is a **compile error**, not a vitest failure (today's `libcall-rows.test.ts`).
- **Seam placement.**
  - The catalogue is the vocabulary of the TSIR fields `libCall.model` and `libCall.form`. ADR-EL-004 puts that vocabulary in `@ts-lean/tsir`, which every consumer already imports.
  - No new package is needed (ADR-EL-002). No Lean name enters TSIR (what sinks Option B). No Effect name enters the core (ADR-EL-016).
- **Decide once, record the decision.**
  - The front is the only place with both the checker and the TSIR types. Recording the form removes `libRow`'s re-derivation, the drift source that repeats the arity check.
  - It lets the TSIR boundary refuse an impossible `libCall`, and it makes the choice reviewable in the goldens.
- **Soundness.** Exhaustive per-owner classification against lib `.d.ts` extends from the mutating-member table to every fact kind. That is what surfaces the `hasOwn`/`Reflect.*` exactness gap and the dead TSL-E310 table found in the probe.
- **Testability.** The interface is the test surface: `selectForm` and `builtinRow` are pure over plain data. The spec 014 §6.3 table becomes a table-driven tsir test with synthetic TSIR types, with no checker, no fixture extraction and no Lean.

## Interface sketch

```ts
// packages/tsir/src/builtins/ref.ts
export type Placement = "instance" | "static" | "constructor" | "value"
export interface BuiltinRef {
  readonly owner: string                 // canonical: "Array" for Array | ReadonlyArray | ArrayConstructor
  readonly member: string                // "map", "isInteger", "constructor", "value"
  readonly placement: Placement
  readonly family?: "TypedArray" | "Iterator"
  readonly spelledOwner: string          // as the origin resolver named it: "ReadonlyArray", "NumberConstructor"
  readonly readonlyView: boolean
}
/** The only parser of `lib:es/…` and `x:es/…` ids; `undefined` for package ids and anything not ES. */
export function builtinRef(id: string): BuiltinRef | undefined
export function builtinRefOfOrigin(origin: Origin): BuiltinRef | undefined
/** The only speller of constructor model ids. */
export function constructorModelId(owner: "Map" | "Set"): LibModelId

// packages/tsir/src/builtins/catalogue.ts
export type FlowSource = "element" | "index" | "receiver" | "accumulator" | "key" | "value" | "result"
export interface CallbackFlow {
  readonly arg: number                               // the callback's argument position
  readonly params: readonly FlowSource[]             // what the member passes, in order
  readonly result: "result" | "resultElement" | "accumulator" | null
}
export type ThrowRule =
  | { readonly k: "never" }
  | { readonly k: "always"; readonly error?: BuiltinError }
  | { readonly k: "unlessArgs"; readonly atLeast: number; readonly error: BuiltinError }      // reduce without init
  | { readonly k: "unlessElementsPrimitive" }                                                 // join / toString / toSorted()
export interface BuiltinFacts {
  readonly writes: { readonly operand: "receiver" | "firstArg"; readonly returnsOperand: boolean; readonly duplicatesSlots: boolean } | null
  readonly indirect: boolean
  readonly result: "value" | "fresh" | "operand" | "liveView" | "receiverItself"
  readonly retainsArgs: boolean
  readonly throws: ThrowRule
  readonly reflects: { readonly operand: "receiverOrFirst" | "first" | "restArgs"; readonly deep: boolean } | null
  readonly membership: "sameValueZero" | "strict" | null
  readonly callbacks: readonly CallbackFlow[]
  readonly callbacksRunSynchronously: boolean
  readonly realm: "refused" | null                   // TSL-E310 operations
}
export interface BuiltinRow {
  readonly ref: Pick<BuiltinRef, "owner" | "member" | "placement" | "family">
  readonly facts: BuiltinFacts
  readonly forms: readonly CallForm[]                // [] ⇒ opaque (the call is the opaque external)
  readonly spec: string                              // "ECMA-262 §23.1.3.21"
}
/** Total: a member of an unknown owner, or an unlisted member, gets the conservative row (retains, may throw, name-based write rule). */
export function builtinRow(ref: BuiltinRef): BuiltinRow
export interface BuiltinConstant { readonly id: LibModelId; readonly spellings: readonly string[]; readonly value: number | "undefined" }
export function builtinConstant(id: string): BuiltinConstant | undefined
export function constantBySpelling(text: string): BuiltinConstant | undefined

// packages/tsir/src/builtins/forms.ts
export type FormId =                                  // generated from the rows: one literal per modelled call shape
  | "Array.map" | "Array.map:idx" | "Array.filter" | "Array.filter:idx" | "Array.find" | "Array.find:idx"
  | "Array.some" | "Array.some:idx" | "Array.every" | "Array.every:idx" | "Array.reduce" | "Array.reduce:idx"
  | "Array.flat" | "Array.slice" | "Array.concat" | "Array.includes:num" | "Array.indexOf:num"
  | "Array.sort:default" | "Array.sort:cmp" | "Array.isArray"
  | "String.split" | "Math.max" | "Math.min" | "Math.floor" | "Math.ceil" | "Math.trunc" | "Math.round"
  | "Math.abs" | "Math.sign" | "Math.pow" | "Set.has"
  | "Map.new" | "Map.new:copy" | "Map.new:entries" | "Set.new" | "Set.new:array" | "Set.new:copy"
export interface CallForm {
  readonly id: FormId
  readonly args: { readonly min: number; readonly max: number }
  readonly callback?: { readonly arg: number; readonly params: number; readonly indexAt?: number; readonly predicate?: boolean }
  /** TSIR-level precondition; `undefined` = accepted, else the located reason the front reports. */
  readonly accepts: (call: FormCall, types: TypeResolver) => string | undefined
  readonly throws?: BuiltinError
}
export interface FormCall { readonly receiver: TsirType | null; readonly args: readonly TsirType[]; readonly result: TsirType }
export interface TypeResolver { readonly resolve: (type: TsirType) => TsirType }   // follows aliases (caller-supplied)
/** Checker-only facts the front adds; absent when reading a tsir/0.2 document. */
export interface CallShapeFacts { readonly callbacks: ReadonlyMap<number, { readonly params: number; readonly rest: boolean } | "no-single-signature"> }
export function selectForm(row: BuiltinRow, call: FormCall, types: TypeResolver, facts?: CallShapeFacts):
  | { readonly k: "form"; readonly form: CallForm }
  | { readonly k: "unmodelled"; readonly reason: string }   // ⇒ opaque external (methods) or TSL-E205 (constructors)

// packages/tsir/src/schema.ts (tsir/0.3)
//   | ({ k: "libCall"; model: LibModelId; form: FormId | null; receiver: TsirExpr | null; args: readonly TsirExpr[] } & ExprMeta)

// packages/translate/src/facade.ts
export interface FacadeRow {
  readonly names: readonly string[]                     // every TsLean name emit() may produce (Lean probe)
  readonly emit: (call: FacadeCall) => { readonly fn: string; readonly monadic: boolean; readonly args: readonly string[] }
}
export const FACADE: { readonly [F in FormId]: FacadeRow }
```

## Consequences for the plan

Epic **BLT**. Order: BLT-01 → (BLT-02 ∥ BLT-03) → BLT-04; BLT-01 → BLT-05 → BLT-06 → BLT-07; BLT-08 lands with BLT-02; BLT-09 is last.

**BLT-01 — Catalogue in `@ts-lean/tsir` (L).**
- Delivers `ref.ts`, `catalogue.ts`, `forms.ts`, `es/<area>.ts` and the `./builtins` subpath export.
- Ports **every** fact from tables 1 and 5–18, 20–26 and the four shape functions as data. No consumer changes.
- Tests: `packages/tsir/test/builtins-ref.test.ts` covers every alias spelling, including `NumberConstructor`, `ObjectConstructor`, `CallableFunction`, typed arrays and iterators, plus every id found in `fixtures/golden/tsir`. `builtins-forms.test.ts` has one case per spec 014 §6.3 / spec 015 row, both the modelled shape and each listed "everything else" shape.
- A **temporary parity test**, `packages/front/test/builtins-parity.test.ts`, asserts that each old function (`mutatingMemberOf`, `returnsFreshContainer`, `externalRetainsArgs`, `externalMayThrow`'s tables, `OWN_KEY_READERS`, `MEMBERSHIP`, `LIB_CALL_TABLE` keys, …) agrees with the catalogue over every id in the goldens and every member of every catalogued lib owner.
- Every deliberate difference is listed in the test with its reason. Only the known defects above may differ.

**BLT-02 — Front reads the catalogue (L; may split into 02a ownership facts / 02b lowering).**
- Wires every front consumer listed in the Decision.
- Deletes `mutating-members.ts`, `registry/es.ts`, `LibraryModelEntry.arity`, tables 5–18, the three shape functions, the inline constructor ids and the `qualifiedText` special cases.
- Effect: `registry/effect.ts` derives from `adapters/effect.ts` `ROWS`.
- **Acceptance:** `node scripts/gen-tsir-goldens.mjs --check` is byte-identical, except where BLT-08's register change lands in the same task.
- **Constraint:** it must not start while T-P2-56 (claimed, `lower/module.ts`) is in flight, or it must take `collectExternals` after T-P2-56 merges.

**BLT-03 — Exhaustive lib classification (M).**
- `packages/front/test/builtins-lib.test.ts` checks every member of every catalogued owner in the pinned lib `.d.ts` against each fact kind: writes, result, retention, throws, reflects, membership, callbacks and realm. It generalises the lib reader of `mutating-members.test.ts`.
- It replaces the lib part of `mutating-members.test.ts` and the classification part of `ownership-params.test.ts`. Both are **deleted**, not kept alongside.

**BLT-04 — Reflective reads and realm refusals from the catalogue (M; soundness).**
- `reflects` covers `hasOwn`, `hasOwnProperty`, `propertyIsEnumerable`, `getOwnPropertyDescriptor(s)`, `getOwnPropertySymbols`, `Reflect.has/get/ownKeys/getOwnPropertyDescriptor` and `structuredClone`. Each one refuses on a non-exact operand with TSL-E305.
- TSL-E310 is enforced by origin for `realm: "refused"` rows. The dead `reflectedOperationRefusal` and its text table are deleted.
- Regression tests at the extraction interface use the probe above: `hasX`/`reflectHas` refused, `keysOf` still refused, an exact operand still extracted.
- Spec 007 §4–§6/§10 lists and spec 008 get a CCR.
- **Measure** TSL-C1 before and after; the added refusals are sound, and the report states the delta.

**BLT-05 — `tsir/0.3` `libCall.form` (M).**
- Adds the schema field and version, decoder validation and the 0.2 migration via `selectForm`. The front writes `form`.
- `node scripts/gen-tsir-goldens.mjs` diffs are **only** added `form` keys, checked by a script. Spec 005 §5/§7/§8 gets a CCR.
- **Coordination:** if D-02 (flow positions) also changes the TSIR schema, the two bumps are sequenced, each its own minor, never concurrent branches.

**BLT-06 — Translator and SMT by form (M).**
- `translate/src/facade.ts`; tables 20–25, `libRow` and the emission branches are deleted.
- The Lean probe of `FACADE` names moves to `translate/test/facade.test.ts`, with per-form emission unit tests (no Lean).
- `translate/test/libcall-rows.test.ts` is **deleted**: the registry/rows agreement is structural now.
- SMT `ROUNDING` keyed by `FormId`.
- **Acceptance:** `node scripts/gen-corpus-lean.mjs --check` is byte-identical, and the Node-vs-Lean e2e suites (`array-index-callbacks`, `array-sort`, `set-has`, …) are unchanged and green.
- **Constraint:** starts only after T-P2-55 (claimed, `translate/src/expr.ts`) merges.

**BLT-07 — Constructor forms (M; absorbs T-P2-59).**
- Adds `Map.new:copy`, `Map.new:entries` and `Set.new:copy` (`Set.new:array` exists).
- Lean `JsMap.copy`/`JsSet.copy` (identity, `@[simp]` lemma) plus grid rows against Node covering order, duplicate keys and SameValueZero, including `-0`/`NaN` keys.
- Node-vs-Lean e2e for `new Map(m)`, `new Map(entries)`, `new Set(s)`. TSL-E205 for string, iterator and other arguments, with regression tests for `new Set("ab")`.
- Depends on BLT-05 and BLT-06, and on `.plan` T-P0-67 for the `entries` form (tuples).

**BLT-08 — Exact externals register (S).**
- `collectExternals` derives from the lowered `extCall`s. Must land together with BLT-02, because canonicalising `NumberConstructor` makes those ids "registered".
- Test: `s.slice(1)` and `xs.map(f, thisArg)` appear in `module.externals`.

**BLT-09 — Close-out (S).**
- Deletes the parity test.
- Adds a check step, `scripts/check-steps/NN-builtin-ids.mjs`: no `lib:es/` / `x:es/` literal, `#prototype` regex or `#constructor` suffix test outside `packages/tsir/src/builtins/**`, tests and goldens.
- Adds a spec check that every `FormId` appears in spec 014 §6.3 / 015.
- Updates PROTOCOL §8 and CONVENTIONS §4/§8: the append-only per-area file becomes `packages/tsir/src/builtins/es/<area>.ts` plus the `es/index.ts` import block. Per D-01, whoever may edit `.plan/` process documents does this.

**Spec and ADR impact.**
- No ADR changes: A′ implements ADR-EL-004, -005 and -016 and extends the reflective list under ADR-EL-012's own rule.
- CCRs: spec 005 (0.3, `form`, the catalogue as model-id vocabulary), 007 (reflective reads, TSL-E310 wiring), 008 (TSL-E205 detail), 014 §6.3 and 015 (forms and constructor forms).

## Migration path

1. **BLT-01.** The catalogue lands unused, with the parity test proving it says what the old tables say. `pnpm check` stays green because nothing reads it yet.
2. **BLT-02 with BLT-08.** Consumers switch one analysis at a time, each commit green. TSIR goldens stay byte-identical, except for the externals register entries BLT-08 adds, which are listed in the handoff.
3. **BLT-03.** The exhaustive lib test replaces the two partial ones.
4. **BLT-04.** The behaviour change: more sound refusals, with a census delta reported.
5. **BLT-05.** Schema 0.3; goldens gain only `form`; 0.2 documents still decode (migration test over the pre-bump goldens kept as a fixture).
6. **BLT-06.** The translator switches to `FACADE`; the corpus is byte-identical.
7. **BLT-07.** New forms; T-P2-59 closed.
8. **BLT-09.** The parity test is deleted; the grep gate and spec check are on; process documents are updated.

## Verification

- **Tables.** 26 fact tables become 1 catalogue, 1 `FACADE` and the adapter's `ROWS`. Id parsing idioms go from 12 to 1 (`builtinRef`), enforced by the BLT-09 grep gate. Owner-alias sites go from 12 to 1 (`ref.ts`).
- **Pure refactors are byte-identical.** TSIR goldens after BLT-02 (except BLT-08's register entries); the Lean corpus after BLT-06 (`gen-corpus-lean.mjs --check`); only-`form` golden diffs after BLT-05.
- **The probe of this decision, re-run:**
  - `Object.hasOwn(p,"x")` / `Reflect.has(p,"x")` on non-exact `p` → TSL-E305 / TSL-E310;
  - `new Map(m)` / `new Set(s)` → translated, and agree with Node in the e2e suite;
  - `new Set("ab")` → TSL-E205;
  - `x:es/String#prototype.slice` and the `thisArg` map → listed in `module.externals`.
- **Compile-time completeness.** Removing a `FACADE` entry fails `tsc`. Adding a lib member to a catalogued owner fails `builtins-lib.test.ts` until it is classified.
- **Cost of adding a built-in.** For a dry-run row such as `Array#prototype.findIndex`, count the files touched: a catalogue row plus `FACADE` plus the Lean facade plus a grid, against today's 5–7 source places.

## Open risks

- **`@ts-lean/tsir` grows beyond schema and codec.**
  - Mitigation: a separate subpath (`@ts-lean/tsir/builtins`); data and pure functions only; no `typescript`/`node:` import, checked by the existing dependency review (ARCHITECTURE §3).
  - The catalogue is the documented vocabulary of `libCall.model`/`form`, not general front logic.
- **Canonicalisation merges owners whose facts differ.** None are known: ReadonlyArray's absent mutators are treated like Array's, a cast, as today. The lib test runs per **spelled** owner, so a divergence shows up as a classification failure, not a silent merge.
- **BLT-04 reduces coverage.** It refuses more (hasOwn, Reflect.*). These refusals are sound, since ADR-EL-012 requires exactness for reflective operations; the census delta is reported, and `//@ exact` remains the escape hatch.
- **Schema-bump collisions.** BLT-05 and a D-02 or other TSIR change could collide. Mitigation: sequence the bumps; each task re-reads `version.ts` at claim.
- **In-flight `.plan` overlaps.**
  - T-P2-55 (`translate/src/expr.ts`): BLT-06 waits for it to merge.
  - T-P2-56 (`lower/module.ts`): BLT-02/08 wait, or take `collectExternals` after it.
  - T-P0-67: BLT-07's `entries` form depends on it.
- **The D-02 contract.**
  - `CallbackFlow`/`FlowSource` are defined here and consumed by D-02's flow-position module.
  - If D-02 needs a fact not listed (for example iterable-like parameters of library signatures, today `ELEMENT_CONTAINERS`, a *type* fact), it is added as a catalogue fact or stays with the type mapper (D-09). It is never a new side table.
- **The D-09 contract.** `callShapeFacts` needs the checker's single-signature, parameter-count and rest-flag facts (the rest bit is hard-coded at `lower/expr.ts:559–567` today). BLT uses the current `callbackShape` until D-09's adapter provides it, then switches to it; the interface is `CallShapeFacts`.
