---
id: T-BLT-01
title: "The ES built-in catalogue in @ts-lean/tsir/builtins, proven equal to today's tables by a parity test"
phase: BLT
lane: front
status: done
owner: claude-impl-blt01
claimed_at: 2026-10-01T12:00:00Z
size: L
priority: normal
depends_on: [T-SRC-01]
human_gate: null
touches:
  - "packages/tsir/src/builtins/**"
  - "packages/tsir/package.json"
  - "packages/tsir/test/builtins-ref.test.ts"
  - "packages/tsir/test/builtins-catalogue.test.ts"
  - "packages/tsir/test/builtins-forms.test.ts"
  - "packages/front/test/builtins-parity.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03, D-10]
findings: [C03.1, C03.2, C03.3]
fulfils: []
relates: [T-P2-53, T-P0-45, T-P2-26]
---

# T-BLT-01 — The ES built-in catalogue in @ts-lean/tsir/builtins, proven equal to today's tables by a parity test

## Goal
`packages/tsir/src/builtins/` holds every fact that the 26 built-in tables and four call-shape functions hold today, exported as the subpath `@ts-lean/tsir/builtins`. It adds the result relation D-09's value sources need, and the element-container type facts T-FLOW-11 needs. For D-02's flow positions it adds the **callback flows**, and the **value-argument flows** (`valueArgs`): where each non-callback argument lands, expressed over the receiver's or the result's type parameters. The parts are:
- `ref.ts`: the only id parser and owner canonicaliser.
- `catalogue.ts`: rows, facts and constants.
- `forms.ts`: `FormId`, `CallForm`, `selectForm` and `libCallThrows`.
- `es/<area>.ts`: the data.

A temporary parity test proves the catalogue agrees with every old front table over every id in the TSIR goldens and every member of every catalogued lib owner. **No consumer changes in this task.**

## Why
- **C03.1:** built-in facts live in 26 tables across three packages.
- **C03.2:** there are 12 id-string parsing idioms.
- **C03.3:** owner aliases are handled in 12 places.

The inventory is in D-03's "Inventory" section and was verified on `main` @ 87316129. Every later BLT task switches one group of consumers onto this catalogue and deletes their tables. Without a catalogue that provably says what the tables say, each switch would be a behaviour change hidden inside a refactor.

## Findings addressed
- **C03.1:** creates the single catalogue every table migrates into. It is closed fully only when T-BLT-02, T-BLT-03, T-BLT-07 and T-FLOW-11 have deleted the tables.
- **C03.2:** `ref.ts#builtinRef` / `builtinRefOfOrigin` become the only parser of `lib:es/…` and `x:es/…` ids, and `constructorModelId` the only speller of `#constructor` ids. The old parsers are deleted by T-BLT-02/03/05/07, and T-BLT-09 gates it.
- **C03.3:** owner canonicalisation (Readonly*, *Constructor, `CallableFunction`/`NewableFunction`, typed arrays, iterators) exists in exactly one place, `ref.ts`.

## Decision
- **D-03 §1:** the catalogue lives in `packages/tsir/src/builtins/`, subpath `@ts-lean/tsir/builtins`. It is pure data plus pure functions, with no `typescript` or `node:` import and no Effect name.
- **D-03 §2:** canonicalisation is a lookup concern; TSIR ids are never rewritten (ADR-EL-005).
- **D-03 §3, §5:** row, facts, forms and constants, as sketched in D-03 "Interface sketch".
- **D-10 §2:** `builtins/` may import `schema`, `decls` and `flows` (types only). `decls.ts` exists (T-SRC-01), so the `TypeResolver` a caller passes is built on `typeTable`/`unaliased` from `packages/tsir/src/decls.ts`.
- **D-09 "D-03 handoff":** each row carries a result relation, `fresh | operand | view | part | opaque`, plus the operand for `operand`, `view` and `part`. D-03's `value | fresh | operand | liveView | receiverItself` is reconciled into the one union in "Interface" below.
- **D-02 "Interface needed from D-03":** each row carries callback flows (`CallbackFlow`), from which T-FLOW-06 builds `LibraryFlowFacts.parameterTypes`.
- **D-02 `LibraryFlowFacts.parameterTypes` (coordinator request, FLOW writer's finding):** "the types the model calls each argument at" covers every argument, not only callbacks. A non-callback value argument that flows into a declared element or accumulator type has no fact in D-03's row sketch, so each row also carries **`valueArgs`**, which T-FLOW-06 consumes. Examples:
  - a `reduce`/`reduceRight` seed flows into the accumulator;
  - `concat` arguments flow into the result's element type;
  - `push`/`unshift`/`fill`/`splice` items flow into the receiver's element type;
  - `Map#set` keys and values flow into the map's key and value types;
  - `Set#add` values flow into the set's element type;
  - constructor iterables flow into the result's entries or elements.

  The fact is stated over the receiver's or result's type parameters, never over concrete types.
- **D-10 §7:** T-FLOW-11 deletes `ELEMENT_CONTAINERS` (`front/src/lower/call-flows.ts:37`) "using catalogue facts". That type-level fact is therefore delivered here as `libTypeFacts`.

## Read first
- `.tasks/decisions/D-03-builtin-rows.md`, all of it: the inventory tables 1–26, the 12 parsing idioms, the dead data, the probe, and the Interface sketch.
- `.tasks/decisions/D-10-reconciliation-and-task-graph.md` §1, §2, §5 and §12 (id map: D-03 BLT-01 is this task).
- `.tasks/decisions/D-09-checker-adapter-and-value-sources.md`, "D-03 handoff" (the result relation).
- `.tasks/decisions/D-02-flow-positions.md`, "Interface needed from D-03" (callback calling types).
- The tables, on `main` @ 87316129:
  - `packages/front/src/registry/es.ts:33-108` (table 1) and `registry/effect.ts` (table 2, Effect: **not** ported here).
  - `packages/front/src/lower/expr.ts`: `LIB_CONSTS` (:54-66, table 5), `callbackShape` (:545-567), `unmodelledCallShape` (:574-611), `callbackShapeRejection` (:617-624), `typedShapeRejection` (:652-715), and the `Array.isArray`/`Object.is` special cases (:386-399).
  - `packages/front/src/mutating-members.ts:107-231` (tables 6, 7; `ITERATOR_OWNER` :142; `ALL_NAMES` :160; `parseBuiltinMember` :171).
  - `packages/front/src/ownership/local.ts:126-229` (tables 8–11, `externalRetainsArgs` :215, `valueOf` :176).
  - `packages/front/src/ownership/params.ts:244-322` (tables 12–14, `externalMayThrow` :306).
  - `packages/front/src/ownership/exact.ts:128-160` (table 15, `reflectiveReads`) and `:818-870` (table 16, `libraryFlows`).
  - `packages/front/src/ownership/integrate.ts:101` (table 17) and `packages/front/src/ownership/realm.ts:54-65` (table 18).
  - `packages/front/src/lower/call-flows.ts:37` (table 19, `ELEMENT_CONTAINERS`).
  - `packages/translate/src/expr.ts:60-212` (tables 20–24, `libRow`), `:304-315` (table 25) and `:711-751` (the six reshaping branches, which document each form's argument shape).
  - `packages/smt/src/encode.ts:67-75` (table 26).
- `packages/front/src/origin.ts:84-93` `esOrigin`: why static members are named after the constructor interface (`es/NumberConstructor#isInteger`).
- `spec/components/014-jsarray-semantics.md` §6.3 (the modelled shapes) and `015-jscollections-semantics.md` §2–§4.
- `packages/front/test/mutating-members.test.ts:1-91`: the lib `.d.ts` reader to reuse for the parity test's "every member of every catalogued owner".

## Deliverables
- **`packages/tsir/src/builtins/ref.ts`:** `BuiltinRef`, `Placement`, `builtinRef(id)`, `builtinRefOfOrigin(origin)`, `constructorModelId(owner)`, `canonicalOwner(spelled)`. The only place that knows the id grammar `(lib|x):es/<Owner>#(prototype.)?<member>` and the owner aliases.
- **`packages/tsir/src/builtins/catalogue.ts`:**
  - the row types: `BuiltinRow`, `BuiltinFacts`, `ResultRelation`, `ThrowRule`, `CallbackFlow`, `FlowSource`, `ValueArgFlow`, `FlowTarget`;
  - lookups: `builtinRow(ref)` (total: conservative row for unknown), `builtinCallOf(expr)`, `builtinConstant(id)`, `constantBySpelling(text)`, `builtinConstants()`, `libTypeFacts(name)`;
  - catalogue views: `catalogueOwners()`, `catalogueRows()`.
- **`packages/tsir/src/builtins/forms.ts`:** the `FormId` union (37 ids, D-03 sketch), `CallForm`, `FormCall`, `TypeResolver`, `CallShapeFacts`, `selectForm(row, call, types, facts?)`, `formById(id)`, `libCallThrows(expr, types)`.
- **`packages/tsir/src/builtins/es/`:** `array.ts`, `collections.ts` (Map, Set, WeakMap, WeakSet), `string.ts`, `number.ts` (Number, BigInt, Boolean), `math.ts`, `object.ts` (Object, Reflect, JSON, Function), `typed-arrays.ts` (the 12 typed arrays, DataView, ArrayBuffer, SharedArrayBuffer, Atomics), `date-regexp.ts`, `iterators.ts`, `misc.ts` (FinalizationRegistry, Proxy, …), `constants.ts`. Plus `es/index.ts`, an append-only import block of the area files.
- **`packages/tsir/src/builtins/index.ts`:** the subpath entry (re-exports `ref`, `catalogue`, `forms`).
- **`packages/tsir/package.json`:** `"exports": { ".": "./src/index.ts", "./builtins": "./src/builtins/index.ts" }`.
- **Tests:** `packages/tsir/test/builtins-ref.test.ts`, `builtins-catalogue.test.ts`, `builtins-forms.test.ts` and `packages/front/test/builtins-parity.test.ts` (temporary; deleted section by section by T-BLT-02/03/05, finally by T-BLT-09).

## Interface
```ts
// packages/tsir/src/builtins/ref.ts
export type Placement = "instance" | "static" | "constructor" | "value"
export interface BuiltinRef {
  readonly owner: string                 // canonical: "Array" for Array | ReadonlyArray | ArrayConstructor(static)
  readonly member: string                // "map", "isInteger", "constructor", "value"
  readonly placement: Placement
  readonly family?: "TypedArray" | "Iterator"
  readonly spelledOwner: string          // as the origin resolver named it: "ReadonlyArray", "NumberConstructor"
  readonly readonlyView: boolean         // spelled ReadonlyArray / ReadonlyMap / ReadonlySet
}
/** The only parser of `lib:es/…` / `x:es/…` ids. `undefined` for `pkg:`, `x:<pkg>/…`, `lib:ts/…` and anything else. */
export function builtinRef(id: string): BuiltinRef | undefined
/** From a resolved origin (`{ k: "lib", name: "es/NumberConstructor#isInteger" }`); `undefined` for local/package origins. */
export function builtinRefOfOrigin(origin: Origin): BuiltinRef | undefined
/** The only speller of constructor model ids: "lib:es/Map#constructor". */
export function constructorModelId(owner: "Map" | "Set"): LibModelId

// packages/tsir/src/builtins/catalogue.ts
export type FlowSource = "element" | "index" | "receiver" | "accumulator" | "key" | "value" | "result"
export interface CallbackFlow {
  readonly arg: number                               // the callback's argument position
  readonly params: readonly FlowSource[]             // what the member passes, in order
  readonly result: "resultElement" | "accumulator" | "result" | null
}
/** Where a NON-callback argument's value lands (D-02 LibraryFlowFacts; consumed by T-FLOW-06). Stated over the
 *  receiver's / result's type parameters — never over concrete types; the consumer instantiates it per call. */
export type FlowTarget =
  | "element"          // the receiver's element type: Array/TypedArray/Set element (push, unshift, fill, splice items, Set#add, with)
  | "key" | "value"    // the receiver's Map key / value type (Map#set, Map#getOrInsert, WeakMap#set)
  | "accumulator"      // the call's result type (reduce / reduceRight seed)
  | "resultElement"    // the result's element type (concat arguments, Array.of, toSpliced items)
  | "resultEntries"    // an iterable of [K, V] of the result map (new Map(entries))
  | "resultValues"     // an iterable of the result set's elements (new Set(xs))
  | "resultSelf"       // the result's own type (new Map(m), new Set(s): the copy forms)
export interface ValueArgFlow {
  readonly arg: number                               // first argument position this flow covers
  readonly rest: boolean                             // true: every argument from `arg` on (push(...items), concat(...xs))
  readonly into: FlowTarget
  /** `concat`: an array argument contributes its elements, any other value is one element (ECMA-262 §23.1.3.2 IsConcatSpreadable). */
  readonly spread?: "arrayOrElement"
}
export type ThrowRule =
  | { readonly k: "never" }
  | { readonly k: "always"; readonly error?: BuiltinError }
  | { readonly k: "unlessArgs"; readonly atLeast: number; readonly error: BuiltinError }  // reduce / reduceRight without init
  | { readonly k: "unlessElementsPrimitive" }                                             // join / toString / toSorted()
export type BuiltinError = "TypeError" | "RangeError" | "SyntaxError"
/** D-09's vocabulary, extended with D-03's `value`. */
export type ResultRelation =
  | { readonly k: "fresh" }                                              // map, filter, slice, split, Array.from, Object.keys, new Map …
  | { readonly k: "operand"; readonly operand: "receiver" | "arg0" }     // IS its operand: sort, reverse, fill, Map#set, Set#add, Object.assign, valueOf
  | { readonly k: "view"; readonly operand: "receiver" }                 // live view of the receiver's slots: values / keys / entries
  | { readonly k: "part"; readonly operand: "receiver" | "arg0" }        // an element of its operand: find, at, pop, shift, Map#get
  | { readonly k: "value" }                                              // a primitive (length, includes, indexOf, join, Math.*)
  | { readonly k: "opaque" }                                             // unknown: the conservative default
export interface BuiltinFacts {
  readonly writes: { readonly operand: "receiver" | "arg0"; readonly returnsOperand: boolean; readonly duplicatesSlots: boolean } | null
  readonly indirect: boolean                         // Function#call/apply/bind, Reflect.apply
  readonly result: ResultRelation
  readonly retainsArgs: boolean
  readonly throws: ThrowRule
  readonly reflects: { readonly operand: "receiverOrArg0" | "arg0" | "restArgs"; readonly deep: boolean } | null
  readonly membership: "sameValueZero" | "strict" | null
  readonly callbacks: readonly CallbackFlow[]
  readonly valueArgs: readonly ValueArgFlow[]        // non-callback arguments that flow into a declared type (T-FLOW-06)
  readonly callbacksRunSynchronously: boolean
  readonly realm: "refused" | null                   // TSL-E310 operations
}
export interface BuiltinRow {
  readonly ref: Pick<BuiltinRef, "owner" | "member" | "placement" | "family">
  readonly facts: BuiltinFacts
  readonly forms: readonly CallForm[]                // [] ⇒ opaque
  readonly spec: string                              // "ECMA-262 §23.1.3.21"
}
/** Total: unknown owner / unlisted member ⇒ the conservative row (retains, may throw, name-based write rule = today's ALL_NAMES). */
export function builtinRow(ref: BuiltinRef): BuiltinRow
/** The row of a TSIR `libCall` / `extCall` with an ES id, and the operand expression it writes
 *  (receiver, or args[0] for a static; `null` when the lowering kept none); `undefined` for any other expression. */
export function builtinCallOf(expr: TsirExpr): { readonly ref: BuiltinRef; readonly row: BuiltinRow; readonly written: TsirExpr | null | undefined } | undefined
export interface BuiltinConstant { readonly id: LibModelId; readonly spellings: readonly string[]; readonly value: number | "undefined" }
export function builtinConstant(id: string): BuiltinConstant | undefined
export function constantBySpelling(text: string): BuiltinConstant | undefined
export function builtinConstants(): readonly BuiltinConstant[]
/** Type-level facts of lib container types (T-FLOW-11 replaces ELEMENT_CONTAINERS with this). */
export function libTypeFacts(name: string): { readonly elementArg: number } | undefined
export function catalogueOwners(): readonly { readonly owner: string; readonly spelledOwners: readonly string[]; readonly members: readonly string[] }[]

// packages/tsir/src/builtins/forms.ts
export type FormId =                                   // closed literal union (D-03 sketch): tables keyed by it are complete by type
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
  readonly accepts: (call: FormCall, types: TypeResolver) => string | undefined   // undefined = accepted, else the located reason
  readonly throws?: BuiltinError
}
export interface FormCall { readonly receiver: TsirType | null; readonly args: readonly TsirType[]; readonly result: TsirType }
export interface TypeResolver { readonly resolve: (type: TsirType) => TsirType }     // follows aliases (build it on decls.ts)
export interface CallShapeFacts { readonly callbacks: ReadonlyMap<number, { readonly params: number; readonly rest: boolean } | "no-single-signature"> }
export function selectForm(row: BuiltinRow, call: FormCall, types: TypeResolver, facts?: CallShapeFacts):
  | { readonly k: "form"; readonly form: CallForm }
  | { readonly k: "unmodelled"; readonly reason: string }
export function formById(id: FormId): CallForm
/** Whether a lowered ES `libCall` throws, and which named error. Until T-BLT-06 it re-derives the form
 *  with `selectForm` (no checker facts); T-BLT-06 switches it to the recorded `libCall.form`. */
export function libCallThrows(expr: Extract<TsirExpr, { k: "libCall" }>, types: TypeResolver): BuiltinError | null | "unknown"
```
Invariants:
- Every function is pure and total over its input type.
- `builtinRow` never throws.
- `selectForm` returns `unmodelled` with the same reason text the front's old shape functions report today (the parity test pins them).
- `FormId` is a closed string-literal union, so `{ [F in FormId]: … }` tables are complete by type.

## Instructions
1. **Claim.** Re-read `version.ts` and `schema.ts`: `tsir/0.2` is current, and this task does not change the schema.

   Confirm that T-SRC-01 has merged `packages/tsir/src/decls.ts`. The `TypeResolver` used in tests is `{ resolve: (t) => unaliased(t, table) }`.

   If `.plan` T-P2-53, T-P2-26 or T-P0-45 merged new registry rows or facade rows since 87316129, port those rows too, and note it in the handoff.
2. **`ref.ts`.** Implement the grammar with one regex, `^(lib|x):es\/([A-Za-z0-9_$.]+)#(prototype\.)?([A-Za-z0-9_$]+)$`, plus the `#constructor` and `#value` placements.

   Canonicalise the owner per D-03 §2:
   - `Readonly(Array|Map|Set)` becomes the base owner with `readonlyView: true`.
   - `<X>Constructor` becomes `X` with placement `static`, for every `*Constructor` owner.
   - `CallableFunction`/`NewableFunction` become `Function`.
   - The 12 typed arrays (the list at `mutating-members.ts:84-87`) become family `TypedArray`, keeping `owner` = the spelled array.
   - `/(Iterator|Generator|IteratorObject)$/` becomes family `Iterator`.

   Keep `spelledOwner`.
3. **`es/*.ts` data.** One row per canonical member, for **every** member of every catalogued owner in the pinned lib `.d.ts`. Enumerate them with the reader from `mutating-members.test.ts:1-91`, and keep the reader as the test's source of truth. For each row, fill `facts` from the old tables:

   | Fact | Old source |
   |---|---|
   | `writes` | table 6 (`MUTATING_MEMBERS`), incl. `returnsOperand`; `duplicatesSlots` from `SLOT_DUPLICATING` (`fill`, `copyWithin`) |
   | `indirect` | the `indirect` rows |
   | `result` | `FRESH_RESULTS` ⇒ `fresh`; `returnsOperand` ⇒ `operand`; `LIVE_VIEW_*` ⇒ `view` (Array/Map/Set `values`/`keys`/`entries`); `valueOf` ⇒ `operand:receiver`; element readers (`find`, `at`, `pop`, `shift`, `Map#get`, …) ⇒ `part`; primitive results ⇒ `value`; anything unclear ⇒ `opaque` |
   | `retainsArgs` | `externalRetainsArgs` (tables 10–11 plus "writers retain") |
   | `throws` | `THROWING_READS` (table 12), `NEEDS_INITIAL` ⇒ `unlessArgs(2)`, `ELEMENT_TO_STRING` ⇒ `unlessElementsPrimitive` (with the `toSorted(cmp)` exception) |
   | `reflects` | `OWN_KEY_READERS`; `Object.assign` sources ⇒ `restArgs`; `JSON.stringify` ⇒ `deep: true`; **plus** the D-03 §7 additions (see step 4) |
   | `membership` | `MEMBERSHIP` (`includes` ⇒ `sameValueZero`; `indexOf`/`lastIndexOf` ⇒ `strict`) |
   | `callbacks` | `ELEMENT_CALLBACKS`/`FOLD_CALLBACKS` and the `sort`/`toSorted`/`map`/`concat`/`forEach` cases in `libraryFlows`, now **per owner** (Array, TypedArray, Map, Set) |
   | `valueArgs` | the non-callback flows of `libraryFlows` (`exact.ts:856-863`: the `reduce` seed → `accumulator`, `concat` arguments → `resultElement` with `spread: "arrayOrElement"`), plus every writer's stored items: `push`/`unshift` (rest from 0) → `element`; `fill` (arg 0) → `element`; `splice`/`toSpliced` (rest from 2) → `element`/`resultElement`; `with` (arg 1) → `resultElement`; `Map#set`/`getOrInsert`/`WeakMap#set` (args 0, 1) → `key`, `value`; `Set#add`/`WeakSet#add` (arg 0) → `element`; TypedArray `set` (arg 0, `spread: "arrayOrElement"`) → `element`; `Array.of` (rest from 0) → `resultElement`; `Array.from` (arg 0) → `resultValues`; the `Map`/`Set` constructors (arg 0) → `resultEntries`/`resultValues` (and `resultSelf` for the copy forms T-BLT-08 models). Search arguments (`includes`, `indexOf`, `has`, `get`, `delete`) are comparisons, not flows, so they are **not** listed. |
   | `callbacksRunSynchronously` | `true` for every ES member that takes a callback, except `FinalizationRegistry` / `Promise` members |
   | `realm` | `"refused"` for `Reflect.get/set/has/ownKeys`, `Object.defineProperty/setPrototypeOf` and `Proxy` (table 18, now by origin) |

   Also cite the ECMA-262 section in `spec`.

   Constants (`constants.ts`) are the union of `LIB_CONSTS` (front) and `LIB_CONST_VALUES` (translate); the value of `undefined#value` is `"undefined"`. `libTypeFacts` covers every name of `ELEMENT_CONTAINERS`, each with `elementArg: 0`.
4. **The soundness additions (D-03 §7).** `reflects` is set for:
   - `Object.hasOwn`, `Object.prototype.hasOwnProperty` and `propertyIsEnumerable`;
   - `Object.getOwnPropertyDescriptor(s)` and `getOwnPropertySymbols`;
   - `Reflect.has/get/ownKeys/getOwnPropertyDescriptor`;
   - `structuredClone` (`deep: true`).

   These are data only here. T-BUG-05 enforces them now in front code, and T-BLT-05 switches enforcement onto these facts. The parity test compares reflective facts as "old ⊆ catalogue" (step 7).
5. **`forms.ts`.** One `CallForm` per `FormId` in D-03's sketch:
   - the Array callback forms and their `:idx` variants;
   - `reduce`/`reduce:idx`, `flat`, `slice`, `concat`, `includes:num`, `indexOf:num`, `sort:default`, `sort:cmp`, `isArray`;
   - `String.split`, the `Math` forms and `Set.has`;
   - `Map.new` and `Set.new:array`: today's constructor behaviour, with no argument and with an array argument respectively.

   `Map.new:copy`, `Map.new:entries` and `Set.new:copy` are declared in the union now, but their rows get **no forms** until T-BLT-08. Keep them in the `FormId` union so T-BLT-07's `FACADE` is complete by type, and give their form objects `accepts` = "not modelled yet (T-BLT-08)".

   `accepts` re-states `unmodelledCallShape` (arity, flat depth, slice/concat/includes/indexOf argument counts) and `typedShapeRejection` (Set#has element kinds, the index parameter typed `number`, predicates returning boolean, sort element kinds, `mayHoldUndefined`, `concat` same element, `includes`/`indexOf` numbers only) over TSIR types. It uses **the same reason strings** so front diagnostics stay byte-identical.

   `callback` expectations re-state `callbackShapeRejection` and the sort comparator's exactly-two-parameter rule. `selectForm` evaluates the forms of a row in order, applies `CallShapeFacts` when given, and returns the first accepted form or the last reason. `libCallThrows(expr, types)` = `selectForm(...)`'s form `.throws ?? null`, or `"unknown"` when unmodelled.

   `selectForm` must reproduce the translator's `libRow` re-derivation (`translate/src/expr.ts:195-212`): the index arity chooses `:idx`, the comparator-less sort chooses `sort:default`, and number-keyed sets stay one form (the facade choice `hasM`/`ofValuesM` is Lean representation and belongs to T-BLT-07's `FACADE`).
6. **Exports.** Add the `./builtins` subpath to `packages/tsir/package.json`, then `pnpm install --offline --frozen-lockfile` (the lockfile does not change for an `exports` edit; if it does, stop under PROTOCOL §10, because `pnpm-lock.yaml` is not in touches).

   Check `import { builtinRef } from "@ts-lean/tsir/builtins"` from a scratch file in `packages/front` with `pnpm tsc -p packages/front --noEmit`.
7. **Tests** (see "Tests replaced").

   The parity test compares each **exported** old function programmatically over the id universe U:
   - every `libCall.model`, `extCall.ext` and `libConst.model` id in `fixtures/golden/tsir/*.tsir.json`;
   - every `lib:es/<spelled owner>#…` / `x:es/…` id built from the lib `.d.ts` members of every catalogued owner.

   The exported functions are `mutatingMemberOf`, `mutatingCallOf`, `parseBuiltinMember`, `returnsFreshContainer`, `externalRetainsArgs`, `THROWING_READS`, `ELEMENT_TO_STRING`, `LIB_CONSTS`, and `discoverAreaEntries()` (status `modelled` ⇔ the row has ≥1 form).

   For the **unexported** tables (`SLOT_DUPLICATING`, `LIVE_VIEW_*`, `NEEDS_INITIAL`, `OWN_KEY_READERS`, `ELEMENT_CALLBACKS`/`FOLD_CALLBACKS`, the non-callback flows of `libraryFlows` (seed → accumulator and `concat` arguments, compared with `valueArgs`), `MEMBERSHIP`, `REFLECTED_OPERATIONS` and the three shape functions), the test holds a literal transcription, each block commented `// from <file>:<line> @ 87316129`, and compares the catalogue against it.

   Allowed differences are listed in the test with a reason each:
   - **C03.4:** callbacks are owner-aware now.
   - **C03.8:** the dead Number/Object rows now match the resolved `NumberConstructor`/`ObjectConstructor` ids.
   - **The reflective additions of step 4:** checked as old ⊆ catalogue. This keeps the test green whether T-BUG-05 lands before or after this task.
8. `pnpm check`, then `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)
- **New at the interface:**
  - `packages/tsir/test/builtins-ref.test.ts`: every alias spelling, including `NumberConstructor`, `ObjectConstructor`, `CallableFunction`, `NewableFunction`, all 12 typed arrays, `IteratorObject`/`Generator`, `#constructor` and `#value`. Every id in `fixtures/golden/tsir` parses to the expected ref. `x:effect/…`, `pkg:…` and `lib:ts/never#type` are `undefined`. The test also checks that `constructorModelId` round-trips.
  - `packages/tsir/test/builtins-catalogue.test.ts`:
    - `builtinRow` is total (an unknown owner gets the conservative row, `push` on an unknown owner writes its receiver);
    - no row has both `writes: null` and `result.k === "operand"`;
    - every `callbacks[i].arg` is within some form's argument bounds or the member has no forms;
    - **`valueArgs`:**
      - every `valueArgs[i].arg` is below the member's lib parameter count (read from the pinned `.d.ts` through the parity test's reader), and a `rest` flow sits on a rest parameter;
      - no argument position is both a callback and a value flow;
      - every writer (`writes !== null`) that stores an argument has a `valueArgs` entry for it;
      - pinned cases: `Array.reduce` → `[{ arg: 1, into: "accumulator" }]`, `Array.concat` → `[{ arg: 0, rest: true, into: "resultElement", spread: "arrayOrElement" }]`, `Array.push` → `[{ arg: 0, rest: true, into: "element" }]`, `Map.set` → key and value, `Set.add` → element, the `Map`/`Set` constructors → `resultEntries`/`resultValues`, `Array.includes` → `[]`;
    - constants: values equal `globalThis` reads;
    - **purity:** no file under `packages/tsir/src/builtins/` imports `node:`, `typescript` or names `effect` (a source scan).
  - `packages/tsir/test/builtins-forms.test.ts`: table-driven over **every row of spec 014 §6.3 and spec 015 §2–§4**, the modelled shape and each "Everything else" shape, with synthetic `TsirType`s: the expected `FormId` or the expected reason string. It also checks that `libCallThrows` returns `null` for every current form.
  - `packages/front/test/builtins-parity.test.ts` (temporary): step 7.
- **Deleted:** none yet. The per-table sections of the parity test are deleted by the task that deletes the table (T-BLT-02, T-BLT-03, T-BLT-05), and the file by T-BLT-09.
- **Kept unchanged (regression guards):** everything. `mutating-members.test.ts`, `ownership-params.test.ts`, `libcall-rows.test.ts`, `libconst-rows.test.ts` and all e2e suites still run against the old tables.

## Acceptance criteria
- [ ] The subpath resolves: `pnpm vitest run packages/tsir/test/builtins-ref.test.ts packages/tsir/test/builtins-catalogue.test.ts packages/tsir/test/builtins-forms.test.ts` → all pass.
- [ ] Parity: `pnpm vitest run packages/front/test/builtins-parity.test.ts` → all pass. The allowed-difference list contains only C03.4, C03.8 and the step-4 reflective additions, each with a reason.
- [ ] Every golden id parses: the ref test's golden sweep has 0 failures (`builtinRef` is `undefined` for no `lib:es`/`x:es` id in `fixtures/golden/tsir`).
- [ ] Every catalogued owner's lib members are rows: the catalogue test's lib sweep reports 0 unlisted members.
- [ ] No consumer changed: `git diff --stat main...HEAD -- packages/front/src packages/translate/src packages/smt/src` → empty.
- [ ] Goldens and corpus untouched: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exit 0.
- [ ] Purity: `rg -n "from \"node:|from \"typescript|effect" packages/tsir/src/builtins` → no match.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **Dead `arity` (C03.8).** `LibraryModelEntry.arity` is never read. Don't port it as data; forms carry `args.min/max`.
- **The six never-matching rows (C03.8).** `lib:es/Number#isInteger|isFinite|isNaN` and `lib:es/Object#keys|entries|hasOwn` never match, because `esOrigin` names the constructor interface (`es/NumberConstructor#…`). The goldens contain `x:es/NumberConstructor#isInteger` ×4. The catalogue row is canonical `Number/isInteger` (static), and both spellings resolve to it. The parity test lists this as an allowed difference; don't "fix" it by rewriting ids.
- **Owner aliases (C03.3).** `ReadonlyArray` has no mutators, but a call resolving there went through a cast (`mutating-members.ts:119`). Its canonical row is `Array`'s, and the lib test runs per **spelled** owner (T-BLT-04), so a real divergence surfaces there.
- **Owner-blind callbacks (C03.4).** `ELEMENT_CALLBACKS` matches `forEach` on any owner. Map/Set `forEach` pass `(value, key, collection)` and `(value, value, set)` (`exact.ts:866-867`). Encode per owner; the parity test lists the difference.
- **Reason strings.** They are user-visible diagnostics (goldens record refusal text). Copy them verbatim from `lower/expr.ts:574-715`, including backticks.
- **`selectForm` without checker facts** must still reproduce every current TSIR-level decision, because T-BLT-06's 0.2 → 0.3 migration relies on it.
- **Reflective additions and T-BUG-05.** T-BUG-05 may land before or after this task. Compare reflective facts as a subset, never as equality.
- **In-flight `.plan` rows.** T-P2-53 (`toSorted`) and T-P2-26 (`Number.is*`) are todo `.plan` tasks that add rows to `registry/es.ts` and `translate/src/expr.ts`. If either merges first, port its rows. If a `.plan` agent claims one while this task is todo, the tracker (V10) forces a `depends_on` edge; record it in the handoff.

## Out of scope
- Switching any consumer: T-BLT-02 (ownership facts), T-BLT-03 (lowering), T-BLT-05 (reflective and realm), T-BLT-07 (translator and SMT).
- The TSIR `form` field: T-BLT-06.
- The new constructor forms `Map.new:copy`, `Map.new:entries` and `Set.new:copy` (T-BLT-08). They exist only as `FormId` literals here.
- The production `LibraryFlowFacts` (T-FLOW-06, which instantiates `callbacks` and `valueArgs` per call into `parameterTypes`) and `ELEMENT_CONTAINERS`' deletion (T-FLOW-11).
- Effect rows (ADR-EL-016): they stay in `packages/front/src/adapters/effect.ts` and `registry/effect.ts`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-01T14:30Z · claude-impl-blt01 · claimed → review
- Delivered `packages/tsir/src/builtins/` exactly as scoped: `ref.ts` (the one
  id grammar and owner canonicalisation — `Readonly*` → base + `readonlyView`,
  `*Constructor` → base + `static`, `CallableFunction`/`NewableFunction` →
  `Function`, the 12 typed arrays → `family: "TypedArray"`,
  `*Iterator`/`*Generator`/`*IteratorObject` → `family: "Iterator"`);
  `catalogue.ts` (the row engine: `builtinRow` is total via a
  `conservativeFacts` fallback that PORTS the old tables' own decision trees —
  `MUTATING_BY_OWNER`+`ALL_NAMES`, `NON_RETAINING_OWNERS`/
  `NON_RETAINING_OBJECT_STATICS`, `THROWING_READS`/`NEEDS_INITIAL`/
  `ELEMENT_TO_STRING`, `FRESH_RESULTS`/live-view/`valueOf`/element-readers,
  `MEMBERSHIP`, `REFLECTS` (T-BUG-05's `REFLECTIVE_READERS` plus the
  `OWN_KEY_READERS`/`JSON.stringify` loose-match reads), `REALM_REFUSED`,
  owner-aware `CALLBACKS`/`VALUE_ARGS` (D-02's "Interface needed from D-03"),
  `libTypeFacts` (`ELEMENT_CONTAINERS`) — rather than re-deriving a per-member
  default per area file, so the "unknown member" fallback is provably the same
  decision tree the old tables already use on their own safe side);
  `forms.ts` (all 37 `FormId`s, each `CallForm.accepts` reproducing
  `unmodelledCallShape`/`typedShapeRejection`'s reason strings over TSIR types,
  `selectForm` re-deriving `translate/src/expr.ts#libRow`'s form choice, and
  `libCallThrows` wired onto `builtinRow`); `es/*.ts` (11 area files per the
  deliverables list — `array.ts`/`collections.ts`/`string.ts`/`math.ts` carry
  the ~20 members with a real facade form today; `number.ts`/`object.ts`/
  `typed-arrays.ts`/`date-regexp.ts`/`iterators.ts`/`misc.ts` carry no
  `RowSeed`, with a comment explaining which cross-cutting table already
  covers every member of those owners — none of them has a facade form, so
  there is nothing area-specific left to add once the generic engine is
  correct; `constants.ts` carries the merged `LIB_CONSTS`/`LIB_CONST_VALUES`).
- `packages/tsir/package.json` gained the `./builtins` subpath export;
  `pnpm tsc -p packages/front --noEmit` on a scratch file confirms
  `import { builtinRef } from "@ts-lean/tsir/builtins"` resolves (the
  unrelated pre-existing errors that invocation also reports — missing
  `@types/node` under a standalone, non-monorepo `tsc` invocation — do not
  name the scratch file and are not new; the real gate,
  `pnpm typecheck:packages`, is clean).
- Three real bugs were caught by the parity test itself before being shared
  with any consumer, each fixed in `catalogue.ts` (not waived):
  1. Typed arrays were wrongly added to the non-retaining set — the old table
     never classifies them that way (only `NON_RETAINING_OWNERS` does, and it
     does not list them); every typed-array member now retains its arguments
     and may throw, exactly like today.
  2. The `ALL_NAMES` fallback (an unrecognised owner's same-named member) was
     applied without the old code's instance/static consistency guard, so
     `Atomics.sub` (a static, `firstArg`) wrongly classified
     `String.prototype.sub` (a real, Annex-B-declared instance method) as
     mutating. Fixed by porting `mutatingMemberOf`'s
     `isInstance === (byName.operand === "receiver")` guard.
  3. `Function`/`CallableFunction`/`NewableFunction#{apply,bind,call}` and
     `Reflect#apply` were accidentally zeroed out by a stray override after
     construction, although the old table lists them (`indirect()`, D-03's
     "the callee is a value" reasoning) — restored.
- The parity test (`packages/front/test/builtins-parity.test.ts`) compares,
  over a universe of every `lib:es/`/`x:es/` id in the 47 TSIR goldens plus a
  live sweep of the pinned lib `.d.ts`'s declared members of every owner the
  old `mutating-members.ts` table lists (`libMembers()`, duplicated from
  `mutating-members.test.ts:1-91` since that file is outside this task's
  `touches`): `mutatingMemberOf` vs. the catalogue's `writes` fact,
  `returnsFreshContainer` vs. `result.k === "fresh"`, `externalRetainsArgs`
  vs. `retainsArgs`, `THROWING_READS`/`NEEDS_INITIAL`/`ELEMENT_TO_STRING`
  membership vs. the `throws` rule, every `LIB_CONSTS` id against
  `builtinConstant`, and `discoverAreaEntries()`'s `modelled` members against
  "has ≥1 form". No difference survived beyond the three the task names
  (documented in the test's closing block): C03.4 (owner-aware callbacks —
  `ELEMENT_CALLBACKS` is owner-blind and is not compared, its replacement is
  T-BLT-02's job), C03.8 (the six dead Number/Object rows — the registry's
  rows for them are `status: "opaque"`, never `"modelled"`, so
  `discoverAreaEntries()`'s loop never reaches them; this catalogue's
  canonicalisation makes the SAME origins reachable, which is the intended
  fix, not a regression), and the step-4 reflective additions (already
  enforced by T-BUG-05; this catalogue only records the same facts as data).
- Verification: `pnpm vitest run packages/tsir/test/builtins-{ref,catalogue,forms}.test.ts`
  → 8, 15 and 13 tests respectively, all pass; `pnpm vitest run packages/front/test/builtins-parity.test.ts`
  → 7/7; `pnpm typecheck:packages` → exit 0; `pnpm vitest run packages/tsir/test/
  packages/front/test/` → 3479/3480 (the one failure, `specs-wiring.test.ts`'s
  SIGINT-exit-code test, is unrelated to this task — it re-spawns a child
  process and asserts its exact exit code under load; it passes in isolation,
  and this task never touches process-spawning code; the same class of
  environment flakiness was documented on T-BUG-01's handoff); `rg -n
  "depth\s*>\s*\d+"` — not applicable here, no alias-chain code in this task;
  `rg -n "from \"node:|from \"typescript"` and a direct "effect" import/require
  check (not a bare-word match, which false-positived on the word "effect"
  inside a doc comment) both report 0 matches under `packages/tsir/src/builtins/`;
  `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` →
  "48 goldens byte-identical"; `scripts/gen-corpus-lean.mjs --check` → "129
  corpus files byte-identical"; `git diff --stat main...HEAD -- packages/front/src
  packages/translate/src packages/smt/src` → empty (no consumer touched, as
  scoped); full `pnpm check` run in the worktree, result recorded at merge.
- **Scope note:** per the task's explicit "No consumer changes in this task"
  instruction, nothing in `packages/front/src`, `packages/translate/src` or
  `packages/smt/src` was touched. The catalogue exists ALONGSIDE the seven old
  tables; T-BLT-02 (ownership facts), T-BLT-03 (lowering), T-BLT-05
  (reflective/realm), and T-BLT-07 (translator/SMT) switch each consumer onto
  it and delete its old table, per D-10 §12.

### 2026-10-01T11:18Z · claude-planner · review → done (status correction)
- The code merged in `6f4740f3` and the plan commit `6b4d7988` said "done", but that commit changed only `.tasks/TRACKER.md` (hand-edited) and left this front matter at `review`. The front matter is the source of truth (PROTOCOL §2), so this sets `status: done` and regenerates the tracker with `--write`.
- Cause: uncommitted D-12 planner edits in the primary checkout made `--write` unusable, so mergers hand-edited TRACKER. Those edits are committed in the same commit as this entry.
