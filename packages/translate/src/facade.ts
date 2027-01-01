import { builtinRef, conversionKind, defaultSortKind, formById, ownResultOf, replacerParamKind, NATIVE_ERROR_CONSTRUCTORS } from "@ts-lean/tsir/builtins"
import type { FormId, TypeResolver } from "@ts-lean/tsir/builtins"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { TranslatorRefusal } from "./refusal.ts"
import { JSON_PARSE_ROW, JSON_STRINGIFY_ROW } from "./adapters/json.ts"
import { jsStringTerm } from "./print.ts"
import { compileLiteral, regExpFields } from "./regex-term.ts"

/** The translator's whole library knowledge: which Lean term a call FORM emits (D-03 §8, T-BLT-07).
 *
 * The front end decides which form a library call is (`libCall.form`, the catalogue's `selectForm`); the
 * translator reads that decision and looks the form up here. `FACADE` is keyed by the closed union `FormId`, so a
 * form without a row is a compile error, not a test failure. A row holds the Lean names it may emit (probed in
 * real Lean by `facade.test.ts`) and an `emit` returning the function, whether the application is fallible
 * (bound with `←`), and the arguments in their final order, the receiver included.
 *
 * What stays here is Lean REPRESENTATION, never a form decision: the facade choice by element key kind
 * (`hasM`/`ofValuesM` for number keys, `sortDefaultStr` vs `sortDefault`) reads the call's types, because two
 * `frac` keys cannot be told apart (T-P1-21) while string and boolean keys keep the pure term. */

/** One library call, its operands already emitted (and bound) by `emitExpr`. */
export interface FacadeCall {
  readonly form: FormId
  /** The library model the front end resolved (`lib:es/TypeError#constructor`): a row whose Lean term names WHICH member
   * built the value (the error constructors' `name`, T-P6-17) reads it. Absent: such a row refuses. */
  readonly model?: string
  /** The receiver as an application argument (parenthesised), or `null` for a static member. */
  readonly receiver: string | null
  /** The arguments as application arguments (parenthesised), in source order. */
  readonly args: readonly string[]
  /** The same arguments, unparenthesised (a list literal separates them with commas). */
  readonly bareArgs: readonly string[]
  /** The arguments as one list, where a declaration's lists are written in pieces (`literal-size.ts`, T-P6-256). */
  readonly pieces?: string
  readonly receiverType: TsirType | null
  readonly argTypes: readonly TsirType[]
  readonly resultType: TsirType
  /** The arguments' TSIR expressions: a row whose emission depends on how a value was built reads them (the order of a
   * record's keys for `JSON.stringify`, T-P5-10). Absent: a row that reads them refuses what they would decide. */
  readonly argExprs?: readonly TsirExpr[]
  /** The program's declarations as the catalogue's forms read them (aliases followed, records' fields, enums): the same
   * resolver the front end's `selectForm` judged the call with (T-P5-10). */
  readonly types?: TypeResolver
  /** The call stands in the text of a module constant, whose value Lean's kernel computes. A table of texts has a form there that does not compare every
   * pair of keys (T-P6-814); a function keeps the plain form, which its proofs speak of. */
  readonly inConstant?: boolean
  /** The Lean spelling of a type and of a record field's projection, from the declaration's naming scope. */
  readonly lean?: FacadeLean
}

/** The Lean spellings a row may need beyond its own names (T-P5-10). */
export interface FacadeLean {
  readonly type: (type: TsirType) => string
  readonly field: (name: string) => string
  /** A fresh Lean binder from the declaration's name supply (never a source name). */
  readonly fresh: (base: string) => string
  /** `tuple-forms.ts#structureNames` of a tuple type; absent where no type of a program is read. */
  readonly structures?: (type: TsirType) => readonly string[]
}

export type FacadeEmission = { readonly fn: string; readonly monadic: boolean; readonly args: readonly string[] }

export interface FacadeRow {
  /** Every `TsLean` name `emit` may produce; `facade.test.ts` checks each one exists in real Lean. */
  readonly names: readonly string[]
  readonly emit: (call: FacadeCall) => FacadeEmission | TranslatorRefusal
  /** The Lean result is `Option E` for `E` the receiver's ELEMENT (`xs.find(f)`, `xs.at(i)`: an element of the receiver or
   * absent; `m.get(k)`: a value of the map or absent). When `E` is itself an option (`(W | undefined)[]`) that is `Option (Option W)` while an element `undefined`
   * and an absent one are one JavaScript value, so the emitter joins it (`flattenOption`, T-BLT-15). Whether the row's
   * result is an option under an optional chain is `memberResultOf`'s (`@ts-lean/tsir/builtins`, T-BLT-31); `String.at` is not one (a string's element is a string, never an option). */
  readonly elementResult?: true
  // What the emitters must know of the form beyond its term (D-03, T-TRK-54): they read the row and never test a form id
  // (`tests/translate-form-guard.test.ts`).
  /** The row takes a list of LISTS, so a receiver whose elements are tuples has no emission: a tuple is an array in
   * JavaScript and a product in Lean. */
  readonly tupleElements?: "refused"
  /** The row takes a list of lists, and JavaScript keeps an element that is no list: over a type of which no value is a list, the call is its
   * receiver (T-P6-642). */
  readonly otherElements?: "kept"
  /** The row appends a LIST, so an argument that is a tuple has no emission, for the same reason. */
  readonly tupleArgument?: "refused"
  /** The term names no type of its own, so it is emitted with the Lean type of the call's result (`(fn : T)`, C03.25). */
  readonly annotateResult?: true
  /** The result keeps the receiver's elements a callback accepts, or the first one: under a type predicate `x is W` they
   * are typed `W`, and each is narrowed to it (`expr.ts#predicateNarrowing`, T-BLT-34, T-P6-134). */
  readonly predicateNarrows?: true
  /** The form's members are the `Date` setters: each returns the time value it stores, so a local builder is rebound to
   * the cell of that value (`builders.ts`, T-P6-53). */
  readonly dateSetter?: true
  /** The form reads the host clock: the Lean function applied to the declaration's clock and the read's site (T-P6-60). */
  readonly clockRead?: string
  /** The term passes a value that the call may throw, at the declared error type, so the call runs at that type also in a block whose steps run at
   * another one (`expr/lib-call.ts`, T-P6-394). `json-parse-in-a-carrying-try.test.ts` asks Lean which names take such a value. */
  readonly passesThrown?: true
}

/** The `Date.UTC` arguments' defaults, by position (ECMA-262 §21.4.3.4 steps 2-8); the year is never absent (the form takes
 * one to seven arguments). */
const DATE_UTC_DEFAULTS: readonly string[] = ["(TsLean.JsNum.int 0)", "(TsLean.JsNum.int 0)", "(TsLean.JsNum.int 1)", "(TsLean.JsNum.int 0)", "(TsLean.JsNum.int 0)", "(TsLean.JsNum.int 0)", "(TsLean.JsNum.int 0)"]

/** The UTC getters of a `Date` (T-P6-52), each `TsLean.JsDate.<member> : Cell → JsNum`. */
const DATE_GETTERS: readonly string[] = ["getUTCFullYear", "getUTCMonth", "getUTCDate", "getUTCDay", "getUTCHours", "getUTCMinutes", "getUTCSeconds", "getUTCMilliseconds"]
/** The UTC setters of a `Date` (T-P6-52) besides `setTime`, and how many OPTIONAL arguments each takes after its first. */
const DATE_SETTER_OPTIONALS: ReadonlyMap<string, number> = new Map([["setTime", 0], ["setUTCMilliseconds", 0], ["setUTCSeconds", 1], ["setUTCMinutes", 2], ["setUTCHours", 3], ["setUTCDate", 0], ["setUTCMonth", 1], ["setUTCFullYear", 2]])
const DATE_SETTERS: readonly string[] = [...DATE_SETTER_OPTIONALS.keys()].filter((m) => m !== "setTime")
/** The local-time getters of a `Date` (T-P6-54, realm.8), each `TsLean.JsDate.<member> [Zone] : Cell → JsNum`. */
const DATE_LOCAL_GETTERS: readonly string[] = ["getFullYear", "getMonth", "getDate", "getDay", "getHours", "getMinutes", "getSeconds", "getMilliseconds", "getTimezoneOffset"]
/** The local-time setters of a `Date` (T-P6-54, realm.8), and how many OPTIONAL arguments each takes after its first. */
const DATE_LOCAL_SETTER_OPTIONALS: ReadonlyMap<string, number> = new Map([["setMilliseconds", 0], ["setSeconds", 1], ["setMinutes", 2], ["setHours", 3], ["setDate", 0], ["setMonth", 1], ["setFullYear", 2]])

/** The `Date` instance member a call's model names, when it is one of `members`. */
function dateMember(call: FacadeCall, members: readonly string[]): string | undefined {
  const ref = call.model === undefined ? undefined : builtinRef(call.model)
  return ref !== undefined && ref.owner === "Date" && ref.placement === "instance" && members.includes(ref.member) ? ref.member : undefined
}

const dateNoEmission = (call: FacadeCall, form: FormId): TranslatorRefusal =>
  new TranslatorRefusal("TSL-E500", `the library call form \`${form}\` has no emission for ${call.model === undefined ? "a call whose member is not named" : `\`${call.model}\` with ${call.args.length} argument(s)`}`)

const JS_KEY_NUM = "TsLean.JsKey.num"
const JS_KEY_BOOL = "TsLean.JsKey.bool"
const JS_KEY_STR = "TsLean.JsKey.str"

/** The `JsKey` constructor a set of `elem` holds: of a literal type, the constructor of the literal's kind (T-P6-171). */
export function setKey(elem: TsirType): string {
  const literal = elem.k === "lit" ? typeof elem.value : undefined
  if (elem.k === "num" || literal === "number") return JS_KEY_NUM
  if (elem.k === "bool" || literal === "boolean") return JS_KEY_BOOL
  return JS_KEY_STR
}

/** The `JsKey` constructor a map of this type holds. */
const mapKey = (type: TsirType): string => (type.k === "map" ? setKey(type.key) : JS_KEY_STR)

const setElemKey = (type: TsirType | null): string => (type !== null && type.k === "set" ? setKey(type.elem) : JS_KEY_STR)

const recv = (call: FacadeCall): readonly string[] => (call.receiver === null ? [] : [call.receiver])

/** A callback form: monadic, the callback(s) first and the receiver LAST (structural recursions on the list;
 * `TsLean.Array` proves `partial_fixpoint` monotonicity for each, T-P0-29/T-P0-30). */
const receiverLast = (fn: string): FacadeRow => ({ names: [fn], emit: (call) => ({ fn, monadic: true, args: [...call.args.map((text, i) => droppingArguments(call, text, i)), ...recv(call)] }) })

/** The argument `text` at `index`, as the row calls it: a function that declares fewer parameters than the form passes is given the first ones,
 * and the others are dropped (T-P6-261; ECMA-262 §10.2.11). One of no parameter is a function of `Unit` (`types.ts`). The converter of its flow
 * has given a rest parameter its list already (`convert.ts#etaRestFunction`). */
function droppingArguments(call: FacadeCall, text: string, index: number): string {
  const passed = formById(call.form).callback
  const own = call.argTypes[index]
  const type = own === undefined ? undefined : call.types?.resolve(own) ?? own
  if (passed?.arg !== index || type?.k !== "fn" || type.rest === true || type.params.length >= passed.params) return text
  const taken = type.params.map(() => call.lean?.fresh("p") ?? "p")
  const dropped = Array.from({ length: passed.params - taken.length }, () => "_")
  return `(fun ${[...taken, ...dropped].join(" ")} => ${text} ${taken.length === 0 ? "()" : taken.join(" ")})`
}

/** A fallible member with the receiver first. */
const receiverFirst = (fn: string): FacadeRow => ({ names: [fn], emit: (call) => ({ fn, monadic: true, args: [...recv(call), ...call.args] }) })

/** A pure member with the receiver first. */
const pureFirst = (fn: string): FacadeRow => ({ names: [fn], emit: (call) => ({ fn, monadic: false, args: [...recv(call), ...call.args] }) })

/** One part of each own `[key, value]` pair of a plain object. */
const partOfEntries = (part: "fst" | "snd"): FacadeRow => ({
  names: ["TsLean.JsMap.ownEntries", "_root_.List.map", `_root_.Prod.${part}`],
  emit: (call) => ({ fn: "_root_.List.map", monadic: false, args: [`_root_.Prod.${part}`, `(TsLean.JsMap.ownEntries ${call.args[0]})`] }),
})

/** A read of the host clock (T-P6-60, H-18): pure, and a position in the enclosing function's clock, which `emit` does
 * not see: `expr.ts` (`emitClockRead`) applies `clockRead` to it. */
const clockRead = (fn: string): FacadeRow => ({ names: [fn], emit: () => ({ fn, monadic: false, args: [] }), clockRead: fn })

const math = (member: string): FacadeRow => receiverFirst(`TsLean.Math.${member}`)

const noEmission = (form: FormId, why: string): FacadeRow => ({
  names: [],
  emit: () => new TranslatorRefusal("TSL-E500", `the library call form \`${form}\` ${why}`),
})

/** `includes` (SameValueZero, ECMA-262 §7.2.11) and `indexOf` (strict equality, §7.2.14) over number elements: the
 * equality function leads. Both are FALLIBLE: the model does not compare two `frac` operands, so the equality fails
 * `nonIntegral` there exactly like `JsNum.strictEq` (T-P1-21). */
const withEquality = (fn: string, eq: string): FacadeRow => ({
  names: [fn, eq],
  emit: (call) => ({ fn, monadic: true, args: [eq, ...recv(call), ...call.args] }),
})

/** The `ReplacerCall` reader of each replacer parameter kind (`replacerParamKind`, T-P6-73). */
const REPLACER_READERS = { str: "TsLean.JsString.ReplacerCall.str", opt: "TsLean.JsString.ReplacerCall.opt", num: "TsLean.JsString.ReplacerCall.num" } as const

/** A function replacement (`String.replace:regexp:fn`, `String.replaceAll:regexp:fn`, T-P6-73): the program's replacer is
 * adapted to the model's one-argument callback `ReplacerCall → JsResult ε JsString`. Each declared parameter `i` is read
 * from the call by its kind (`replacerParamKind`, the form's own decision), in order, and the replacer is applied to them:
 * `fun c => ReplacerCall.str c 0 >>= fun a0 => … >>= fun ak => f a0 … ak`; a replacer of no parameter is applied to `()`
 * (`types.ts`: a function of no parameter is a function of `Unit`). The binders come from the declaration's name supply,
 * so they never capture a name the replacer's own term reads. */
function replacerRow(fn: string): FacadeRow {
  return {
    names: [fn, ...Object.values(REPLACER_READERS)],
    emit: (call) => {
      const replacer = call.argTypes[1]
      if (replacer === undefined || replacer.k !== "fn" || call.args[1] === undefined) return new TranslatorRefusal("TSL-E500", `the library call form \`${call.form}\` has no function replacement`)
      if (call.lean === undefined || call.types === undefined) return new TranslatorRefusal("TSL-E500", `the library call form \`${call.form}\` needs the declaration's name supply and types`)
      const lean = call.lean
      const types = call.types
      const c = lean.fresh("c")
      const reads: string[] = []
      const binders: string[] = []
      for (const [index, param] of replacer.params.entries()) {
        const kind = replacerParamKind(param, types)
        if (kind === undefined) return new TranslatorRefusal("TSL-E500", `the library call form \`${call.form}\`: replacer parameter ${index + 1} has no reader`)
        const binder = lean.fresh("a")
        reads.push(`${REPLACER_READERS[kind]} ${c} ${index} >>= fun ${binder} => `)
        binders.push(binder)
      }
      const applied = `${call.args[1]} ${binders.length === 0 ? "()" : binders.join(" ")}`
      return { fn, monadic: true, args: [...recv(call), call.args[0]!, `(fun ${c} => ${reads.join("")}${applied})`] }
    },
  }
}

export const FACADE: { readonly [F in FormId]: FacadeRow } = {
  "Array.map": receiverLast("TsLean.Array.mapM"),
  "Array.map:idx": receiverLast("TsLean.Array.mapIdxM"),
  "Array.filter": { ...receiverLast("TsLean.Array.filterM"), predicateNarrows: true },
  "Array.filter:idx": { ...receiverLast("TsLean.Array.filterIdxM"), predicateNarrows: true },
  "Array.find": { ...receiverLast("TsLean.Array.findM"), elementResult: true, predicateNarrows: true },
  "Array.find:idx": { ...receiverLast("TsLean.Array.findIdxM"), elementResult: true, predicateNarrows: true },
  "Array.some": receiverLast("TsLean.Array.someM"),
  "Array.some:idx": receiverLast("TsLean.Array.someIdxM"),
  "Array.every": receiverLast("TsLean.Array.everyM"),
  "Array.every:idx": receiverLast("TsLean.Array.everyIdxM"),
  // `xs.reduce(f, init)`: a left fold in evaluation order, monadic callback `(accumulator, element)`; the empty
  // array yields `init` (the no-initial-value form throws a TypeError and is no form: the call stays opaque).
  "Array.reduce": receiverLast("TsLean.Array.reduceM"),
  "Array.reduce:idx": receiverLast("TsLean.Array.reduceIdxM"),
  // `xs.flat()` (depth 1): pure. It flattens the members that are arrays, tuples included (T-CHK-06 audit).
  "Array.flat": { ...pureFirst("TsLean.Array.flat"), tupleElements: "refused", otherElements: "kept" },
  // `xs.slice(b?, e?)`: clamped relative bounds, BOTH explicit in the facade: an absent start is `0` and an absent
  // end is `xs.length` (ECMA-262 §23.1.3.27 steps 3-9). Fallible on a `frac` bound.
  "Array.slice": {
    names: ["TsLean.Array.slice", "TsLean.JsNum.int", "TsLean.Array.length"],
    emit: (call) => ({
      fn: "TsLean.Array.slice",
      monadic: true,
      args: [...recv(call), call.args[0] ?? "(TsLean.JsNum.int 0)", call.args[1] ?? `(TsLean.Array.length ${call.receiver})`],
    }),
  },
  // `xs.at(i)` (ECMA-262 §23.1.3.1): a negative integer counts from the end, NaN reads the first element, an infinity or
  // an index out of range is `undefined` (`none`), a fractional index fails `nonIntegral`. The ONLY row that reaches
  // `atIndex`: the bracket read `xs[i]` is `getIndex` (T-BLT-13). Fallible (`JsResult`); the Lean result is already
  // the `T | undefined` option.
  "Array.at": { ...receiverFirst("TsLean.Array.atIndex"), elementResult: true },
  // `xs.concat(ys)` for an array of the receiver's element type: pure `++`. JavaScript spreads an array argument, a tuple included.
  "Array.concat": { ...pureFirst("TsLean.Array.concat"), tupleArgument: "refused" },
  "Array.includes:num": withEquality("TsLean.Array.includesM", "TsLean.Array.sameValueZeroNumM"),
  // `xs.includes(v)` over `unknown` elements (T-P0-45): SameValueZero over the carrier, decided where the carrier can
  // decide it; a pair of objects (identity, R-Identity) or of fractions fails the model unless a decided match exists.
  "Array.includes:unknown": receiverFirst("TsLean.Unknown.includes"),
  "Array.indexOf:num": withEquality("TsLean.Array.indexOfM", "TsLean.Array.strictNumM"),
  // `xs.sort()` (ECMA-262 §23.1.3.30.2: the keys are `ToString` of the elements, compared by code units). Strings
  // are their own keys and the order is total, so the string sort is pure; numbers are displayed by the fallible
  // `String()` row. The element kind is Lean representation, not a form.
  "Array.sort:default": defaultSortRow("Array.sort:default"),
  // `xs.sort(cmp)` (EL-COMP-014 §7): the comparator is called on every ordered pair and the sort is exact on a
  // consistent comparator; an inconsistent, throwing or frac-valued one fails the model.
  "Array.sort:cmp": receiverLast("TsLean.Array.sort"),
  // `xs.toSorted()` / `xs.toSorted(cmp)` (ECMA-262 §23.1.3.34, T-P2-53): the same rows on a copy (`sort cmp` IS
  // `toSorted cmp` in Lean; the receiver is never written).
  "Array.toSorted:default": defaultSortRow("Array.toSorted:default"),
  "Array.toSorted:cmp": receiverLast("TsLean.Array.toSorted"),
  // `Array.isArray` lowers to the `typeTest` node (T-BLT-03), never to a `libCall`.
  "Array.isArray": noEmission("Array.isArray", "is lowered to a type test, not emitted as a facade call"),
  "String.split": {
    names: ["TsLean.JsString.split"],
    // split (s) (sep : Option JsString) (limit : Option JsNum)
    emit: (call) => ({
      fn: "TsLean.JsString.split",
      monadic: true,
      args: [...recv(call), call.args[0] === undefined ? "none" : `(some ${call.args[0]})`, call.args[1] === undefined ? "none" : `(some ${call.args[1]})`],
    }),
  },
  // `s.at(i)` (ECMA-262 §22.1.3.2): the same index rule over UTF-16 code units; one unit, as a one-unit string, or
  // `none`. The only row that reaches `atIdx` (the bracket read `s[i]` is `JsString.get`, T-BLT-13).
  "String.at": { ...receiverFirst("TsLean.JsString.atIdx") },
  // `s.includes(t, position?)` (ECMA-262 §22.1.3.8, T-P0-78): a search over UTF-16 code units from the position clamped to
  // `[0, len]`; `"".includes("")` is `true`. Fallible: a `frac` position fails `nonIntegral` (an absent one is `none`).
  "String.includes": {
    names: ["TsLean.JsString.includes"],
    // includes (s t : JsString) (fromIdx : Option JsNum)
    emit: (call) => ({ fn: "TsLean.JsString.includes", monadic: true, args: [...recv(call), call.args[0]!, call.args[1] === undefined ? "none" : `(some ${call.args[1]})`] }),
  },
  // `s.trim()`, `s.trimStart()`, `s.trimEnd()` (ECMA-262 §22.1.3.32 to .34, T-P6-99): total functions of the receiver.
  "String.trim": pureFirst("TsLean.JsString.trim"),
  "String.trimStart": pureFirst("TsLean.JsString.trimStart"),
  "String.trimEnd": pureFirst("TsLean.JsString.trimEnd"),
  // T-P6-07 (EL-COMP-012 §6.1): the modelled regular-expression engine of `lean/TsLean/Regex.lean`. A literal builds its
  // value from the compiled pattern (pure); a match can exhaust the engine's fuel bound, so the members are fallible.
  // re.test(s): `test (re : RegExp) (s : JsString)`.
  "RegExp.test": { ...receiverFirst("TsLean.RegExp.test") },
  // s.replace(re, r): `replaceRegExp (s : JsString) (re : RegExp) (replacement : JsString)`.
  "String.replace:regexp": { ...receiverFirst("TsLean.JsString.replaceRegExp") },
  // s.split(re, limit?): `splitRegExp (s : JsString) (re : RegExp) (limit : Option JsNum)`.
  "String.split:regexp": {
    names: ["TsLean.JsString.splitRegExp"],
    emit: (call) => ({ fn: "TsLean.JsString.splitRegExp", monadic: true, args: [...recv(call), call.args[0]!, call.args[1] === undefined ? "none" : `(some ${call.args[1]})`] }),
  },
  // T-P6-44: the match array (`(string | undefined)[]`, `List (Option JsString)`), the search position and `replaceAll`.
  // re.exec(s): `exec (re : RegExp) (s : JsString) : JsResult ε (Option (List (Option JsString)))`.
  "RegExp.exec": { ...receiverFirst("TsLean.RegExp.exec") },
  // s.match(re): `matchRegExp (s : JsString) (re : RegExp)`.
  "String.match:regexp": { ...receiverFirst("TsLean.JsString.matchRegExp") },
  // s.search(re): `searchRegExp (s : JsString) (re : RegExp) : JsResult ε JsNum`.
  "String.search:regexp": { ...receiverFirst("TsLean.JsString.searchRegExp") },
  // s.replaceAll(re, r): `replaceAllRegExp (s : JsString) (re : RegExp) (replacement : JsString)`.
  "String.replaceAll:regexp": { ...receiverFirst("TsLean.JsString.replaceAllRegExp") },
  // T-P6-73: `matchAll` where its iterator is consumed at once (the list of every match array) and a function replacement.
  // s.matchAll(re): `matchAllRegExp (s : JsString) (re : RegExp) : JsResult ε (List (List (Option JsString)))`.
  "String.matchAll:regexp": { ...receiverFirst("TsLean.JsString.matchAllRegExp") },
  // s.replace(re, fn): `replaceRegExpFn (s : JsString) (re : RegExp) (f : ReplacerCall → JsResult ε JsString)`.
  "String.replace:regexp:fn": replacerRow("TsLean.JsString.replaceRegExpFn"),
  // s.replaceAll(re, fn): `replaceAllRegExpFn`, the same under `g`.
  "String.replaceAll:regexp:fn": replacerRow("TsLean.JsString.replaceAllRegExpFn"),
  // /p/f: `RegExp.mk source flags pattern groups global multiline unicode`, from the literal's own texts (`argExprs`).
  "RegExp.literal": {
    names: ["TsLean.RegExp.mk"],
    emit: (call) => {
      const [pattern, flags] = call.argExprs ?? []
      if (pattern?.k !== "lit" || typeof pattern.value !== "string" || flags?.k !== "lit" || typeof flags.value !== "string") {
        return new TranslatorRefusal("TSL-E500", "a `RegExp.literal` call whose pattern and flags are not the literal's texts")
      }
      const compiled = compileLiteral(pattern.value, flags.value)
      if (typeof compiled === "string") return new TranslatorRefusal("TSL-E500", `a regular-expression literal outside the model: ${compiled}`)
      return { fn: "TsLean.RegExp.mk", monadic: false, args: regExpFields(compiled) }
    },
  },
  // `max`/`min` take the argument LIST (variadic in JS).
  "Math.max": { names: ["TsLean.Math.max"], emit: (call) => ({ fn: "TsLean.Math.max", monadic: true, args: [call.pieces ?? `[${call.bareArgs.join(", ")}]`] }) },
  "Math.min": { names: ["TsLean.Math.min"], emit: (call) => ({ fn: "TsLean.Math.min", monadic: true, args: [call.pieces ?? `[${call.bareArgs.join(", ")}]`] }) },
  "Math.floor": math("floor"),
  "Math.ceil": math("ceil"),
  "Math.trunc": math("trunc"),
  "Math.round": math("round"),
  "Math.abs": math("abs"),
  "Math.sign": math("sign"),
  "Math.pow": math("pow"),
  // `Number.isInteger` / `isFinite` / `isNaN` over a number (ECMA-262 §21.1.2.10/.2/.4, T-P2-26): the total, pure
  // `JsNum` predicates (`lean/TsLean/Num.lean`); no fault, no bind.
  "Number.isInteger": pureFirst("TsLean.JsNum.isInteger"),
  "Number.isSafeInteger": pureFirst("TsLean.JsNum.isSafeInteger"),
  "Number.isFinite": pureFirst("TsLean.JsNum.isFinite"),
  "Number.isNaN": pureFirst("TsLean.JsNum.isNaN"),
  // `s.has(v)`: the set holds `JsKey`s, so the argument is wrapped in the key the element type names. A set of
  // numbers uses the fallible `hasM` (the model does not compare two `frac` keys, T-P1-21); strings and booleans
  // keep the pure `has` (SameValueZero, ECMA-262 §24.2.3.7).
  "Set.has": {
    names: ["TsLean.JsSet.has", "TsLean.JsSet.hasM", JS_KEY_NUM, JS_KEY_BOOL, JS_KEY_STR],
    emit: (call) => {
      const key = setElemKey(call.receiverType)
      return { fn: key === JS_KEY_NUM ? "TsLean.JsSet.hasM" : "TsLean.JsSet.has", monadic: key === JS_KEY_NUM, args: [...recv(call), ...call.args.map((a) => `(${key} ${a})`)] }
    },
  },
  // `m.has(k)` (ECMA-262 §24.1.3.7, T-P6-328): the key wrapped as for `m.get(k)`, over numbers the fallible `hasM`.
  "Map.has": {
    names: ["TsLean.JsMap.has", "TsLean.JsMap.hasM", JS_KEY_NUM, JS_KEY_BOOL, JS_KEY_STR],
    emit: (call) => {
      const key = call.receiverType === null ? JS_KEY_STR : mapKey(call.receiverType)
      const numeric = key === JS_KEY_NUM
      return { fn: numeric ? "TsLean.JsMap.hasM" : "TsLean.JsMap.has", monadic: numeric, args: [...recv(call), ...call.args.map((a) => `(${key} ${a})`)] }
    },
  },
  // `m.get(k)` (ECMA-262 §24.1.3.6, T-P2-138): the value at the first entry whose key is SameValueZero to `k`, `none`
  // (`undefined`) when there is none. The argument is wrapped in the key the map's key type names; a map keyed by numbers
  // uses the fallible `getM` (the model does not compare two `frac` keys, T-P1-21). The option is the map's VALUE or
  // absent, so a value `V | undefined` is joined (`elementResult`).
  "Map.get": {
    names: ["TsLean.JsMap.get", "TsLean.JsMap.getM", JS_KEY_NUM, JS_KEY_BOOL, JS_KEY_STR],
    elementResult: true,
    emit: (call) => {
      const key = call.receiverType === null ? JS_KEY_STR : mapKey(call.receiverType)
      const numeric = key === JS_KEY_NUM
      return { fn: numeric ? "TsLean.JsMap.getM" : "TsLean.JsMap.get", monadic: numeric, args: [...recv(call), ...call.args.map((a) => `(${key} ${a})`)] }
    },
  },
  // `new Map()`: `JsMap.empty` names no value type, and a receiver position (`new Map<K, V>().size`) or the copy
  // constructor (`new Map(new Map<K, V>())`) gives Lean none to unify with (C03.25, T-BLT-25). `JsSet` has no parameter,
  // so `Set.new` needs no annotation.
  "Map.new": { ...pureFirst("TsLean.JsMap.empty"), annotateResult: true },
  // `new Map(m)` (ECMA-262 §24.1.1.1): the copy iterates the source in insertion order and `set`s each entry, so under
  // value semantics it is the same value: the identity `JsMap.copy` (`copy_eq`, `rfl`). Pure; no key is compared.
  "Map.new:copy": { names: ["TsLean.JsMap.copy"], emit: (call) => ({ fn: "TsLean.JsMap.copy", monadic: false, args: [...call.args] }) },
  // `new Map(entries)` over an array of [K, V] tuples: the entries are seeded by `set` in order (a duplicate key keeps its
  // first position and takes the last value), the keys wrapped in the key of the RESULT's key type by `Prod.map`
  // (a point-free map: a binder `fun p => …` would be a name the translator invents, which the name-capture validator,
  // T-P2-40, rejects). A map keyed by numbers
  // is built by the fallible `ofEntriesM` (two `frac` keys cannot be told apart, T-P1-21), as `Set.new:array` does.
  "Map.new:entries": {
    names: ["TsLean.JsMap.ofEntries", "TsLean.JsMap.ofEntriesM", "TsLean.JsMap.ofTexts", "TsLean.JsMap.ofNumbersM", "_root_.List.map", "_root_.Prod.map", "_root_.id", JS_KEY_NUM, JS_KEY_BOOL, JS_KEY_STR],
    emit: (call) => {
      const key = mapKey(call.resultType)
      const numeric = key === JS_KEY_NUM
      if (key !== JS_KEY_BOOL && call.inConstant === true) return { fn: numeric ? "TsLean.JsMap.ofNumbersM" : "TsLean.JsMap.ofTexts", monadic: numeric, args: [call.args[0]!] }
      return { fn: numeric ? "TsLean.JsMap.ofEntriesM" : "TsLean.JsMap.ofEntries", monadic: numeric, args: [`(_root_.List.map (_root_.Prod.map ${key} _root_.id) ${call.args[0]})`] }
    },
  },
  // `new Set()` and `new Set(xs)`: the elements are wrapped in the key of the RESULT's element type; a set of
  // numbers is built by the fallible `ofValuesM` (two `frac` elements cannot be told apart, T-P1-21).
  "Set.new": setConstructor(false),
  "Set.new:array": setConstructor(true),
  // `new Set(s)` (ECMA-262 §24.2.1.1): the same value under value semantics, the identity `JsSet.copy`. Pure.
  "Set.new:copy": { names: ["TsLean.JsSet.copy"], emit: (call) => ({ fn: "TsLean.JsSet.copy", monadic: false, args: [...call.args] }) },
  // `new Error(m)` and the six NativeErrors (T-P6-17): the error record `{ name, message }` of `lean/TsLean/Value.lean` in
  // its `tsl-value/0` view (the type is opaque: the value travels as `TsLean.TslValue`). `name` is the constructor's, read
  // from the call's model; no message is the prototype's `""`. Pure: a string message runs no user code and never throws.
  "Error.new": {
    names: ["TsLean.JsError.construct", "TsLean.JsError.constructEmpty", "TsLean.JsString.ofUtf16"],
    emit: (call) => {
      const owner = call.model === undefined ? undefined : builtinRef(call.model)?.owner
      if (owner === undefined || !NATIVE_ERROR_CONSTRUCTORS.includes(owner)) return new TranslatorRefusal("TSL-E500", `the library call form \`Error.new\` has no emission for ${call.model === undefined ? "a call whose constructor is not named" : `\`${call.model}\``}`)
      const name = jsStringTerm(owner)
      return call.args.length === 0 ? { fn: "TsLean.JsError.constructEmpty", monadic: false, args: [name] } : { fn: "TsLean.JsError.construct", monadic: false, args: [name, call.args[0]!] }
    },
  },
  // `Date.UTC(y, m?, d?, h?, min?, s?, ms?)` (ECMA-262 §21.4.3.4, T-P6-32): the time-value model of
  // `lean/TsLean/Lib/Date.lean`, `utc (y m dt h min s ms : JsNum)`, an absent argument filled in by its default (step 2-8:
  // month 0, date 1, every time field 0). Fallible: a non-integral argument fails `nonIntegral`, an unsafe intermediate
  // `unsafeNumber`, a year or month outside the engine's `MakeDay` range `unsupported`.
  "Date.UTC": {
    names: ["TsLean.JsDate.utc", "TsLean.JsNum.int"],
    emit: (call) => ({ fn: "TsLean.JsDate.utc", monadic: true, args: DATE_UTC_DEFAULTS.map((fallback, i) => call.args[i] ?? fallback) }),
  },
  // `Date` objects (T-P6-52, realm.7): the time-value cell `TsLean.JsDate.Cell` of `lean/TsLean/Lib/Date.lean`.
  // `new Date(t)` of a Number: `ofTime t`, TimeClip(ToNumber(t)); fallible (a non-integral `t` fails `nonIntegral`).
  "Date.new:time": { names: ["TsLean.JsDate.ofTime"], emit: (call) => ({ fn: "TsLean.JsDate.ofTime", monadic: true, args: [...call.args] }) },
  // `new Date(s)` of a string (T-P6-55): `ofString s`, the Date Time String Format of `lean/TsLean/Lib/DateParse.lean`
  // over the zone instance (a date-time without an offset is local time, realm.8); fallible (`unsupported` outside the
  // format, never V8's lenient parse).
  "Date.new:parse": { names: ["TsLean.JsDate.ofString"], emit: (call) => ({ fn: "TsLean.JsDate.ofString", monadic: true, args: [...call.args] }) },
  // `Date.parse(s)` of a string (T-P6-55): the time value of `new Date(s)`, `TsLean.JsDate.parse s`. Fallible, like it.
  "Date.parse": { names: ["TsLean.JsDate.parse"], emit: (call) => ({ fn: "TsLean.JsDate.parse", monadic: true, args: [...call.args] }) },
  // `Date.now()` / `new Date()` (T-P6-60, H-18).
  "Date.now": clockRead("TsLean.JsDate.Clock.now"),
  "Date.new:now": clockRead("TsLean.JsDate.Clock.date"),
  // `new Date(d)` of a `Date`: the slot read of §21.4.2.1 step 4.a, a cell with the same time value. Pure.
  "Date.new:copy": { names: ["TsLean.JsDate.copy"], emit: (call) => ({ fn: "TsLean.JsDate.copy", monadic: false, args: [...call.args] }) },
  // `d.getTime()`, `d.valueOf()` and the number-hint coercion of `d`: the time value. Pure.
  "Date.timeValue": pureFirst("TsLean.JsDate.timeValue"),
  // `d.getUTC<Field>()`: `TsLean.JsDate.getUTC<Field> d`, the member read from the call's model. Pure.
  "Date.getUTC": {
    names: DATE_GETTERS.map((m) => `TsLean.JsDate.${m}`),
    emit: (call) => {
      const member = dateMember(call, DATE_GETTERS)
      return member === undefined ? dateNoEmission(call, "Date.getUTC") : { fn: `TsLean.JsDate.${member}`, monadic: false, args: [...recv(call)] }
    },
  },
  // `d.setTime(t)` / `d.setUTC<Field>(…)`: the new time value, `TsLean.JsDate.<member> d a (some b | none) …`, every
  // optional argument an `Option` (an absent one is the date's own field). Fallible like `Date.UTC`. The front end selects
  // it on a fresh receiver only (`TSL-E313` elsewhere), so the written cell is unobservable.
  "Date.setUTC": {
    dateSetter: true,
    names: ["TsLean.JsDate.setTime", ...DATE_SETTERS.map((m) => `TsLean.JsDate.${m}`)],
    emit: (call) => {
      const member = dateMember(call, ["setTime", ...DATE_SETTERS])
      const optional = member === undefined ? undefined : DATE_SETTER_OPTIONALS.get(member)
      if (member === undefined || optional === undefined || call.args.length < 1 || call.args.length > 1 + optional) return dateNoEmission(call, "Date.setUTC")
      const rest = Array.from({ length: optional }, (_, i) => (call.args[i + 1] === undefined ? "none" : `(some ${call.args[i + 1]})`))
      return { fn: `TsLean.JsDate.${member}`, monadic: true, args: [...recv(call), call.args[0]!, ...rest] }
    },
  },
  // `d.get<Field>()` / `d.getTimezoneOffset()` (T-P6-54, realm.8): `TsLean.JsDate.<member> d`, over the zone instance
  // the emitted module's `variable [TsLean.JsDate.Zone]` binds (every theorem quantifies over it). Pure.
  "Date.getLocal": {
    names: DATE_LOCAL_GETTERS.map((m) => `TsLean.JsDate.${m}`),
    emit: (call) => {
      const member = dateMember(call, DATE_LOCAL_GETTERS)
      return member === undefined ? dateNoEmission(call, "Date.getLocal") : { fn: `TsLean.JsDate.${member}`, monadic: false, args: [...recv(call)] }
    },
  },
  // `d.set<Field>(…)` (T-P6-54, realm.8): the new time value, `TsLean.JsDate.<member> d a (some b | none) …` over the zone
  // instance, like `Date.setUTC`. Fallible (a non-integral argument fails `nonIntegral`).
  "Date.setLocal": {
    dateSetter: true,
    names: [...DATE_LOCAL_SETTER_OPTIONALS.keys()].map((m) => `TsLean.JsDate.${m}`),
    emit: (call) => {
      const member = dateMember(call, [...DATE_LOCAL_SETTER_OPTIONALS.keys()])
      const optional = member === undefined ? undefined : DATE_LOCAL_SETTER_OPTIONALS.get(member)
      if (member === undefined || optional === undefined || call.args.length < 1 || call.args.length > 1 + optional) return dateNoEmission(call, "Date.setLocal")
      const rest = Array.from({ length: optional }, (_, i) => (call.args[i + 1] === undefined ? "none" : `(some ${call.args[i + 1]})`))
      return { fn: `TsLean.JsDate.${member}`, monadic: true, args: [...recv(call), call.args[0]!, ...rest] }
    },
  },
  // `JSON.stringify(v)`: the JSON adapter's row (`adapters/json.ts`, T-P5-06), the encoder spelled from `v`'s type.
  "JSON.stringify": JSON_STRINGIFY_ROW,
  // `JSON.parse(s)`: the JSON adapter's row (`adapters/json.ts`, T-P5-09), the parse into the carrier `unknown`, or the
  // parse and the decoder of the cast target `T`.
  "JSON.parse": JSON_PARSE_ROW,
  // `Object.hasOwn` / `keys` / `values` of an `unknown` value the checker narrowed to an object (T-P0-45): its own
  // enumerable properties in [[OwnPropertyKeys]] order (`lean/TsLean/Value.lean`); a non-object fails the model.
  "Object.hasOwn:unknown": receiverFirst("TsLean.Unknown.hasOwn"),
  "Object.keys:unknown": receiverFirst("TsLean.Unknown.keys"),
  "Object.values:unknown": receiverFirst("TsLean.Unknown.values"),
  // `Object.entries(o)` / `Object.fromEntries(xs)` of a string-keyed plain object (T-P6-46, `lean/TsLean/Map.lean`): the
  // own `[key, value]` pairs in the carrier's [[OwnPropertyKeys]] order, and the plain object an array of `[string, V]`
  // pairs builds (a later duplicate key overwrites the value at the first key's position; array-index keys first,
  // ascending). Both pure: no user code runs and nothing throws over the operands the forms accept.
  "Object.entries:record": pureFirst("TsLean.JsMap.ownEntries"),
  // The keys and the values of the same pairs, and whether the carrier has a key (T-P6-786): it holds the enumerable own keys, which are all of them for
  // an object that the front end lets `hasOwn` ask (`seesHiddenKeys`).
  "Object.keys:record": partOfEntries("fst"),
  "Object.values:record": partOfEntries("snd"),
  "Object.hasOwn:record": { names: ["TsLean.JsMap.has", JS_KEY_STR], emit: (call) => ({ fn: "TsLean.JsMap.has", monadic: false, args: [call.args[0]!, `(${JS_KEY_STR} ${call.args[1]})`] }) },
  "Object.fromEntries:record": {
    names: ["TsLean.JsMap.fromEntries", "TsLean.JsMap.fromTexts"],
    emit: (call) => ({ fn: call.inConstant === true ? "TsLean.JsMap.fromTexts" : "TsLean.JsMap.fromEntries", monadic: false, args: [...call.args] }),
  },
  // `k in v` of an `unknown` value the checker narrowed to an object (T-P0-77): `TsLean.Unknown.hasProperty` (an own key, or
  // a key of `Object.prototype`), `none` where the carrier erased the answer (an array, an `other` object): a model failure
  // there, never a guess (the failure term is `convert.ts#NARROW_FAIL`'s, which this file may not import).
  "Reflect.has:unknown": {
    names: ["TsLean.Unknown.hasProperty", "_root_.Option.getDM", "TsLean.failModel", "TsLean.ModelError.unsupported"],
    emit: (call) => ({ fn: "_root_.Option.getDM", monadic: true, args: [`(TsLean.Unknown.hasProperty ${call.args.join(" ")})`, "(TsLean.failModel TsLean.ModelError.unsupported)"] }),
  },
  // The ES global functions (T-P6-18, `lean/TsLean/Global.lean`, EL-COMP-006 §5). `parseInt(s, radix?)` and
  // `parseFloat(s)` parse a prefix of the string and fail the model where the double they produce is not decided
  // (an unsafe integer, a rounding that may land on an integer); the radix is optional in the facade too.
  "globalThis.parseInt": {
    names: ["TsLean.JsNum.parseInt"],
    emit: (call) => ({ fn: "TsLean.JsNum.parseInt", monadic: true, args: [call.args[0]!, call.args[1] === undefined ? "none" : `(some ${call.args[1]})`] }),
  },
  "globalThis.parseFloat": receiverFirst("TsLean.JsNum.parseFloat"),
  // `isNaN(x)` / `isFinite(x)` over a number (the lib's parameter type): ToNumber of a number is the number, so these are
  // the total `JsNum` predicates (never `Number.isNaN` over a string: no form accepts one).
  "globalThis.isNaN": pureFirst("TsLean.JsNum.isNaN"),
  "globalThis.isFinite": pureFirst("TsLean.JsNum.isFinite"),
  // The conversions called without `new`, by the argument's primitive kind (the form's own `conversionKind`).
  "globalThis.String": primitiveConversionRow("String", { num: ["TsLean.JsString.ofNum", true], str: ["_root_.id", false], bool: ["TsLean.JsString.ofBool", false] }),
  "globalThis.Number": primitiveConversionRow("Number", { num: ["_root_.id", false], str: ["TsLean.JsNum.ofJsString", true], bool: ["TsLean.JsNum.ofBool", false] }),
  "globalThis.Boolean": primitiveConversionRow("Boolean", { num: ["TsLean.JsNum.toBool", false], str: ["TsLean.JsString.toBool", false], bool: ["_root_.id", false] }),
}

/** What the type of a call's result follows in an instance of a generic function, where the call can have a wider type than what the row gives (T-P6-773):
 * - `call`: nothing but the call. The value has one type whatever the elements are (a number, a text), or is built by the callback or of the arguments, each of which lands at
 *   the type that the call gives it.
 * - `list`: a list of the receiver's own elements. `one`: one of them (of a map, one of its values), or absent.
 * - `joined`, `flattened`: the receiver's own elements, or those of its lists, with others beside them.
 * - `folded`: the first element, with others beside it: a `reduce` without an initial value, which is no form and stays external. */
export type ResultFollows = "call" | "list" | "one" | "joined" | "flattened" | "folded"

/** {@link ResultFollows} of each form. A new form does not compile until it says it. */
export const RESULT_FOLLOWS: { readonly [F in FormId]: ResultFollows } = {
  "Array.map": "call",
  "Array.map:idx": "call",
  "Array.filter": "list",
  "Array.filter:idx": "list",
  "Array.find": "one",
  "Array.find:idx": "one",
  "Array.some": "call",
  "Array.some:idx": "call",
  "Array.every": "call",
  "Array.every:idx": "call",
  "Array.reduce": "call",
  "Array.reduce:idx": "call",
  "Array.flat": "flattened",
  "Array.slice": "list",
  "Array.at": "one",
  "Array.concat": "joined",
  "Array.includes:num": "call",
  "Array.includes:unknown": "call",
  "Array.indexOf:num": "call",
  "Array.sort:default": "list",
  "Array.sort:cmp": "list",
  "Array.toSorted:default": "list",
  "Array.toSorted:cmp": "list",
  "Array.isArray": "call",
  "String.split": "call",
  "String.at": "call",
  "String.includes": "call",
  "String.trim": "call",
  "String.trimStart": "call",
  "String.trimEnd": "call",
  "RegExp.test": "call",
  "String.replace:regexp": "call",
  "String.split:regexp": "call",
  "RegExp.exec": "call",
  "String.match:regexp": "call",
  "String.search:regexp": "call",
  "String.replaceAll:regexp": "call",
  "String.matchAll:regexp": "call",
  "String.replace:regexp:fn": "call",
  "String.replaceAll:regexp:fn": "call",
  "RegExp.literal": "call",
  "Math.max": "call",
  "Math.min": "call",
  "Math.floor": "call",
  "Math.ceil": "call",
  "Math.trunc": "call",
  "Math.round": "call",
  "Math.abs": "call",
  "Math.sign": "call",
  "Math.pow": "call",
  "Number.isInteger": "call",
  "Number.isSafeInteger": "call",
  "Number.isFinite": "call",
  "Number.isNaN": "call",
  "Set.has": "call",
  "Map.has": "call",
  "Map.get": "one",
  "Map.new": "call",
  "Map.new:copy": "call",
  "Map.new:entries": "call",
  "Set.new": "call",
  "Set.new:array": "call",
  "Set.new:copy": "call",
  "Error.new": "call",
  "Date.UTC": "call",
  "Date.new:time": "call",
  "Date.new:parse": "call",
  "Date.parse": "call",
  "Date.now": "call",
  "Date.new:now": "call",
  "Date.new:copy": "call",
  "Date.timeValue": "call",
  "Date.getUTC": "call",
  "Date.setUTC": "call",
  "Date.getLocal": "call",
  "Date.setLocal": "call",
  "JSON.stringify": "call",
  "JSON.parse": "call",
  "Object.hasOwn:unknown": "call",
  "Object.keys:unknown": "call",
  "Object.values:unknown": "call",
  "Object.entries:record": "call",
  "Object.keys:record": "call",
  "Object.values:record": "call",
  "Object.hasOwn:record": "call",
  "Object.fromEntries:record": "call",
  "Reflect.has:unknown": "call",
  "globalThis.parseInt": "call",
  "globalThis.parseFloat": "call",
  "globalThis.isNaN": "call",
  "globalThis.isFinite": "call",
  "globalThis.String": "call",
  "globalThis.Number": "call",
  "globalThis.Boolean": "call",
}

/** A comparator-less sort (`sort()`, `toSorted()`) by the key kind of the receiver's elements: the catalogue's
 * `defaultSortKind`, the decision the form accepted the call with (aliases followed, a string-carried enum included;
 * T-P2-53). Without the program's types (a checker-less caller) only the structural kinds are read. */
function defaultSortRow(form: FormId): FacadeRow {
  return {
    names: ["TsLean.Array.sortDefaultStr", "TsLean.Array.sortDefault"],
    emit: (call) => {
      const kind = call.receiverType !== null && call.receiverType.k === "array" ? defaultSortKind(call.receiverType.elem, call.types ?? { resolve: (type) => type }) : undefined
      if (kind === "str") return { fn: "TsLean.Array.sortDefaultStr", monadic: false, args: [...recv(call), ...call.args] }
      if (kind === "num") return { fn: "TsLean.Array.sortDefault", monadic: true, args: [...recv(call), ...call.args] }
      return new TranslatorRefusal("TSL-E500", `the library call form \`${form}\` has no facade row for this element type (strings and numbers only)`)
    },
  }
}

/** A global conversion (`String(x)`, `Number(x)`, `Boolean(x)`): the Lean function, and whether it is fallible, per primitive
 * kind of the argument. The kind is read with the catalogue's `conversionKind`, the decision the form accepted the call
 * with; without the program's types (a checker-less caller) only the structural kinds are read. */
function primitiveConversionRow(name: string, byKind: { readonly [K in "num" | "str" | "bool"]: readonly [string, boolean] }): FacadeRow {
  return {
    names: [...new Set(Object.values(byKind).map(([fn]) => fn))],
    emit: (call) => {
      const kind = call.argTypes[0] === undefined ? undefined : conversionKind(call.argTypes[0], call.types ?? { resolve: (type) => type })
      if (kind === undefined) return new TranslatorRefusal("TSL-E500", `the library call form \`globalThis.${name}\` has no facade row for this argument type (a number, a string or a boolean only)`)
      const [fn, monadic] = byKind[kind]
      return { fn, monadic, args: [call.args[0]!] }
    },
  }
}

function setConstructor(withArray: boolean): FacadeRow {
  return {
    names: ["TsLean.JsSet.ofValues", "TsLean.JsSet.ofValuesM", ...(withArray ? ["TsLean.JsSet.ofTexts", "TsLean.JsSet.ofNumbersM", "_root_.List.map", JS_KEY_NUM, JS_KEY_BOOL, JS_KEY_STR] : [])],
    emit: (call) => {
      const key = setElemKey(call.resultType)
      const fn = key === JS_KEY_NUM ? "TsLean.JsSet.ofValuesM" : "TsLean.JsSet.ofValues"
      const first = call.args[0]
      if (first !== undefined && key !== JS_KEY_BOOL && call.inConstant === true) return { fn: key === JS_KEY_NUM ? "TsLean.JsSet.ofNumbersM" : "TsLean.JsSet.ofTexts", monadic: key === JS_KEY_NUM, args: [first] }
      return { fn, monadic: key === JS_KEY_NUM, args: [first === undefined ? "[]" : `(_root_.List.map ${key} ${first})`] }
    },
  }
}

/** Whether a form's row returns an option for every instantiation (`ownResultOf`, T-BLT-31: `find`, `at`, …). A form id
 * is `<Owner>.<member>[:variant]`, the instance member of that owner. */
export function optionResultForm(form: string): boolean {
  const [owner, member] = form.split(":")[0]!.split(".") as [string, string | undefined]
  return member !== undefined && ownResultOf({ owner, member, placement: "instance" }) === "option"
}

/** The forms that break the `elementResult` decision (T-BLT-34, C03.42): a row whose result is an option must declare
 * `elementResult` (its option is the receiver's ELEMENT or absent, joined over `(W | undefined)[]`, T-BLT-15) or be named
 * in `allow` with a non-empty reason (`String.at`: a string's element is a string, never an option). An `allow` entry
 * that names no option-result row, a row that declares `elementResult` anyway, or an entry with no reason, is reported
 * too, so the list cannot go stale. Pure: `facade.test.ts` runs it on `FACADE` and on scratch tables. */
export function elementResultViolations(
  rows: { readonly [form: string]: Pick<FacadeRow, "elementResult"> },
  allow: { readonly [form: string]: string },
  optionResult: (form: string) => boolean = optionResultForm,
): readonly string[] {
  const out: string[] = []
  for (const [form, row] of Object.entries(rows)) {
    if (optionResult(form) && row.elementResult !== true && !Object.hasOwn(allow, form)) {
      out.push(`${form}: an option-result row decides neither elementResult nor an allow-list entry`)
    }
  }
  for (const [form, reason] of Object.entries(allow)) {
    if (!Object.hasOwn(rows, form) || !optionResult(form)) out.push(`${form}: allow-list entry names no option-result row`)
    else if (rows[form]!.elementResult === true) out.push(`${form}: allow-list entry for a row that declares elementResult`)
    if (reason.trim() === "") out.push(`${form}: allow-list entry has no reason`)
  }
  return out
}

/** Every Lean name the rows may emit, sorted. */
export function facadeNames(): readonly string[] {
  return [...new Set(Object.values(FACADE).flatMap((row) => row.names))].sort()
}

/** Whether the call binds with `←`, without emitting its operands: the row's own `monadic`, read on placeholder
 * operands (it depends only on the types). A call with no form, or a form with no emission, is taken to be fallible. */
export function facadeMonadic(call: Extract<TsirExpr, { readonly k: "libCall" }>, types: TypeResolver): boolean {
  const form = call.form
  if (form === null) return true
  const operands = call.args.map(() => "_")
  // Under an optional chain the row is applied to the chain's payload (`o?.a.f(x)`: `f` runs on `o.a`).
  const receiver = call.receiver === null ? null : types.resolve(call.receiver.type)
  const receiverType = receiver !== null && receiver.k === "option" ? types.resolve(receiver.some) : receiver
  const emitted = FACADE[form].emit({
    form,
    model: call.model,
    receiver: call.receiver === null ? null : "_",
    args: operands,
    bareArgs: operands,
    receiverType,
    argTypes: call.args.map((a) => a.type),
    resultType: types.resolve(call.type),
    argExprs: call.args,
    types,
    lean: { type: () => "_", field: (name) => name, fresh: (base) => base },
  })
  return emitted instanceof TranslatorRefusal ? true : emitted.monadic
}
